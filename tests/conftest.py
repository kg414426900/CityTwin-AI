import os
from pathlib import Path

# Default test suite to isolated SQLite file unless user explicitly specifies DATABASE_URL.
_DEFAULT_TEST_DB = (Path(__file__).parent / "_pytest_citytwin.db").resolve().as_posix()
os.environ.setdefault("DATABASE_URL", f"sqlite:///{_DEFAULT_TEST_DB}")
