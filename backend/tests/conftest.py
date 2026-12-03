import os
import sys
import tempfile
from pathlib import Path

# Isolate tests from the real database and from the network.
_tmp = Path(tempfile.mkdtemp(prefix="hr-tests-"))
os.environ["DATABASE_URL"] = f"sqlite:///{(_tmp / 'test.db').as_posix()}"
os.environ["CHROMA_DIR"] = str(_tmp / "no-chroma")  # lexical search only
os.environ.setdefault("OPENAI_API_KEY", "sk-test")

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
