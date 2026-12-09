from pathlib import Path


def resolve_project_root(path: Path) -> Path:
    """Return a stable absolute project path for fixture searches."""
    return path.expanduser().resolve()
