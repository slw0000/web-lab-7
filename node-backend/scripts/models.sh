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

prepare_rank() (
    local original=22c9979ce4fbcdc5acdc310c6641c32797eff1aa980b8f7a2db8a8ea23429a48
    local source=qwen3-reranker-0.6b.gguf
    local configured=8e92b4ed0c9eb9f2c9c22243a48510888442d38c1722f34cba65c13ad28e0e01
    if [[ -f "$rank_file" ]]; then
        verify "$rank_file" "$configured"
        return
    fi
    if [[ ! -f "$source" ]]; then
        curl -fL --retry 2 -o qwen3.part \
            "https://huggingface.co/ggml-org/Qwen3-Reranker-0.6B-Q8_0-GGUF/resolve/main/qwen3-reranker-0.6b-q8_0.gguf"
        verify qwen3.part "$original"
        mv qwen3.part "$source"
    else
        verify "$source" "$original"
    fi

    local output
    output=$(mktemp -d "$cache/rerank.XXXXXX")
    trap 'rm -f "$output/model.gguf"; rmdir "$output"' EXIT
    docker run --rm \
        -v "$cache/$source:/original.gguf:ro" \
        -v "$scripts/reranker-config.json:/reranker-config.json:ro" \
        -v "$scripts/prepareReranker.py:/prepare.py:ro" \
        -v "$output:/out" python:3.12-slim \
        sh -ec 'pip install -q --no-cache-dir --timeout 60 gguf==0.19.0 && python /prepare.py'
    verify "$output/model.gguf" "$configured"
    mv "$output/model.gguf" "$rank_file"
)

embedding=lab7local/bge-m3:daec91ff
reranker=lab7local/qwen3:en-8e92b4ed
rank_file=qwen3-reranker-8e92b4ed.gguf

configure() {
    local model=$1 file=$2 prepare=$3 mode=$4 context=$5
    shift 5
    if ! docker model inspect "$model" >/dev/null 2>&1; then
        "$prepare"
        docker model package --gguf "$cache/$file" --context-size "$context" "$model" 2>&1 | tail -c 200
    fi
    if docker model configure show "$model" | node -e '
        const [mode, ...flags] = process.argv.slice(1);
        const configs = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
        process.exit(configs.some(c => c.Mode === mode &&
            JSON.stringify(c.Config["runtime-flags"]) === JSON.stringify(flags)) ? 0 : 1);
    ' "$mode" --mmap "$@"; then
        return
    fi
    docker model configure --mode "$mode" "$model" -- --mmap "$@"
    for attempt in {1..15}; do
        if ! docker model ps | grep -F "$model" | grep -q Loading; then break; fi
        sleep 1
    done
    docker model unload "$model"
}

case " $* " in
    *" metadata "*) exit 0 ;;
    *" up "*)
        exec >> "$cache/compose.log" 2>&1
        docker desktop enable model-runner
        configure "$embedding" bge-m3.gguf prepare_embed embedding 8192 --pooling cls -np 4 -b 8192 -ub 8192
        configure "$reranker" "$rank_file" prepare_rank reranking 2048 -np 1 -b 2048 -ub 2048
        ;;
    *" down "*|*" stop "*) docker model unload "$embedding" "$reranker" >&2 ;;
    *) exit 0 ;;
esac
