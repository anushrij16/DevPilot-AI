import httpx

from app.core.config import get_settings


class GitHubAPIError(RuntimeError):
    pass


def _headers() -> dict[str, str]:
    headers = {
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
    }
    token = get_settings().github_token
    if token:
        headers["Authorization"] = f"Bearer {token}"
    return headers


def get_repository(owner: str, name: str) -> dict:
    url = f"https://api.github.com/repos/{owner}/{name}"
    try:
        response = httpx.get(url, headers=_headers(), timeout=15.0)
        if response.status_code == 404:
            raise GitHubAPIError("GitHub repository was not found")
        response.raise_for_status()
    except httpx.HTTPError as exc:
        raise GitHubAPIError("GitHub REST API request failed") from exc
    try:
        payload = response.json()
    except ValueError as exc:
        raise GitHubAPIError("GitHub REST API returned invalid JSON") from exc
    if not isinstance(payload, dict):
        raise GitHubAPIError("GitHub REST API returned an invalid response")
    return payload


def resolve_commit(owner: str, name: str, ref: str) -> str:
    url = f"https://api.github.com/repos/{owner}/{name}/commits/{ref}"
    try:
        response = httpx.get(url, headers=_headers(), timeout=15.0)
        if response.status_code == 404:
            raise GitHubAPIError("The requested branch or commit was not found")
        response.raise_for_status()
    except httpx.HTTPError as exc:
        raise GitHubAPIError("Could not resolve repository commit") from exc
    try:
        payload = response.json()
    except ValueError as exc:
        raise GitHubAPIError("GitHub returned invalid commit data") from exc
    sha = payload.get("sha") if isinstance(payload, dict) else None
    if not isinstance(sha, str) or len(sha) < 7:
        raise GitHubAPIError("GitHub returned an invalid commit SHA")
    return sha
