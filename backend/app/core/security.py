import json
import threading
import time
from collections import defaultdict, deque
from collections.abc import Awaitable, Callable
from typing import Any


class _SlidingWindowLimiter:
    def __init__(self) -> None:
        self._requests: dict[tuple[str, str], deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def allow(self, client: str, bucket: str, limit: int, now: float | None = None) -> bool:
        current = time.monotonic() if now is None else now
        key = (client, bucket)
        with self._lock:
            requests = self._requests[key]
            while requests and current - requests[0] >= 60:
                requests.popleft()
            if len(requests) >= limit:
                return False
            requests.append(current)
            return True


class LocalRequestGuard:
    max_body_bytes = 1_048_576
    read_requests_per_minute = 600
    write_requests_per_minute = 120

    def __init__(self, app: Callable[..., Awaitable[None]]) -> None:
        self.app = app
        self._limiter = _SlidingWindowLimiter()

    async def __call__(self, scope: dict[str, Any], receive, send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        client = scope.get("client")
        client_host = client[0] if client else ""
        if client_host not in {"127.0.0.1", "::1", "testclient"}:
            await self._respond(send, 403, "DevPilot is restricted to local single-user development until authentication is implemented")
            return

        path = scope.get("path", "")
        method = scope.get("method", "GET").upper()
        if path.startswith("/api/"):
            bucket = "write" if method not in {"GET", "HEAD", "OPTIONS"} else "read"
            limit = self.write_requests_per_minute if bucket == "write" else self.read_requests_per_minute
            if not self._limiter.allow(client_host, bucket, limit):
                await self._respond(
                    send,
                    429,
                    "Local API rate limit exceeded; retry shortly",
                    extra_headers=[(b"retry-after", b"60")],
                )
                return

        content_length = next(
            (value.decode("latin-1") for key, value in scope.get("headers", []) if key.lower() == b"content-length"),
            None,
        )
        if content_length is not None:
            try:
                request_size = int(content_length)
            except ValueError:
                await self._respond(send, 400, "Invalid Content-Length")
                return
            if request_size < 0:
                await self._respond(send, 400, "Invalid Content-Length")
                return
            if request_size > self.max_body_bytes:
                await self._respond(send, 413, "Request body exceeds the 1 MiB limit")
                return

        messages = []
        body_size = 0
        while True:
            message = await receive()
            messages.append(message)
            if message["type"] == "http.request":
                body_size += len(message.get("body", b""))
                if body_size > self.max_body_bytes:
                    await self._respond(send, 413, "Request body exceeds the 1 MiB limit")
                    return
                if not message.get("more_body", False):
                    break
            elif message["type"] == "http.disconnect":
                break

        async def replay_receive():
            if messages:
                return messages.pop(0)
            return {"type": "http.request", "body": b"", "more_body": False}

        async def secure_send(message):
            if message["type"] == "http.response.start":
                headers = list(message.get("headers", []))
                headers.extend(
                    [
                        (b"x-content-type-options", b"nosniff"),
                        (b"referrer-policy", b"no-referrer"),
                        (b"x-frame-options", b"DENY"),
                    ]
                )
                message = {**message, "headers": headers}
            await send(message)

        await self.app(scope, replay_receive, secure_send)

    @staticmethod
    async def _respond(send, status_code: int, detail: str, extra_headers=None) -> None:
        body = json.dumps({"detail": detail}).encode("utf-8")
        headers = [
            (b"content-type", b"application/json"),
            (b"content-length", str(len(body)).encode("ascii")),
            (b"x-content-type-options", b"nosniff"),
            (b"referrer-policy", b"no-referrer"),
            (b"x-frame-options", b"DENY"),
        ]
        if extra_headers:
            headers.extend(extra_headers)
        await send({"type": "http.response.start", "status": status_code, "headers": headers})
        await send({"type": "http.response.body", "body": body})
