import json
from pathlib import Path
from subprocess import run

from gguf import GGUFReader

source = GGUFReader("/original.gguf")
config = json.loads(Path("/reranker-config.json").read_text())
config["chat_template"].append({
    "name": "default",
    "template": source.fields["tokenizer.chat_template"].contents(),
})
Path("/config.json").write_text(json.dumps(config))
run(
    ["gguf-new-metadata", "/original.gguf", "/out/model.gguf",
     "--chat-template-config", "/config.json"],
    check=True,
)
