def validate_port(port: int) -> int:
    """Return a valid TCP port."""
    assert 1 <= port <= 65535
    return port
