#!/bin/bash
set -euo pipefail

scripts=$(cd "$(dirname "$0")" && pwd)
cache="$HOME/.cache/lab7"
mkdir -p "$cache"
cd "$cache"

verify() {
    echo "$2  $1" | shasum -a 256 -c -
}

prepare_embed() {
    local digest=daec91ffb5dd0c27411bd71f29932917c49cf529a641d0168496c3a501e3062c
    if [[ -f bge-m3.gguf ]]; then
        verify bge-m3.gguf "$digest"
        return
    fi
    curl -fL --retry 2 -o bge-m3.part "https://registry.ollama.ai/v2/library/bge-m3/blobs/sha256:$digest"
    verify bge-m3.part "$digest"
    mv bge-m3.part bge-m3.gguf
}

prepare_rank() {
    local original=22c9979ce4fbcdc5acdc310c6641c32797eff1aa980b8f7a2db8a8ea23429a48
    local previous=76ef118d44725d8535b3178874f7492ae4c54263d5a7a6423e199e9376f798c9
    local configured=facc32f4153df62bfeb612b1f75d0b917cb95062537ad671091d4aaa4f0127d4
    local model=qwen3-reranker-en.gguf
    if [[ -f "$model" ]]; then
        local checksum
        checksum=$(shasum -a 256 "$model")
        if [[ ${checksum%% *} == "$configured" ]]; then
            return
        fi
        if [[ ${checksum%% *} != "$previous" ]]; then
            echo "Unexpected SHA-256 for $model" >&2
            exit 1
        fi
        # Обновляем только шаблон в копии, работающий сервер сохраняет старый файл.
        cp "$model" qwen3.part
    else
        curl -fL --retry 2 -o qwen3.part \
            "https://huggingface.co/ggml-org/Qwen3-Reranker-0.6B-Q8_0-GGUF/resolve/main/qwen3-reranker-0.6b-q8_0.gguf"
        verify qwen3.part "$original"
    fi
    node "$scripts/prepareReranker.ts" qwen3.part
    verify qwen3.part "$configured"
    mv qwen3.part "$model"
}

case "${1:-}" in
    prepare) prepare_embed; prepare_rank; exit 0 ;;
    embed)
        prepare_embed
        set -- -m bge-m3.gguf --embedding --pooling cls --port 8081 -ub 8192 -np 4
        ;;
    rank)
        prepare_rank
        set -- -m qwen3-reranker-en.gguf --reranking --port 8082 -ub 2048 -np 4
        ;;
    *) echo "Usage: models.sh prepare|embed|rank" >&2; exit 1 ;;
esac
exec llama-server "$@" -c 8192 -b 8192 --host 127.0.0.1
