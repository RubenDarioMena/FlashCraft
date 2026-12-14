#!/usr/bin/env bash
# Prepare the pinned engine on the Linux x64 web builders, then publish the whole portal.
set -euo pipefail
cd "$(dirname "$0")/.."

cache="$PWD/.upstream-cache/cad-toolchain"
export CARGO_HOME="$cache/cargo"
export RUSTUP_HOME="$cache/rustup"
export CARGO_BUILD_JOBS="${CARGO_BUILD_JOBS:-1}"
bindgen=$(sed -n 's/^wasm-bindgen = "=\(.*\)"/\1/p' cad/engine/Cargo.toml)
bin="$cache/wasm-bindgen-$bindgen"
export PATH="$bin:$CARGO_HOME/bin:$PATH"
mkdir -p "$bin"
tmp=$(mktemp -d "$cache/download.XXXXXXXX")
trap 'rm -rf "$tmp"' EXIT

download() {
  curl --fail --silent --show-error --location --retry 3 "$1" --output "$2"
}

if [[ ! -x "$CARGO_HOME/bin/rustup" ]]; then
  url=https://static.rust-lang.org/rustup/dist/x86_64-unknown-linux-gnu/rustup-init
  download "$url" "$tmp/rustup-init"
  download "$url.sha256" "$tmp/rustup-init.sha256"
  printf '%s  %s\n' "$(awk '{print $1}' "$tmp/rustup-init.sha256")" "$tmp/rustup-init" | sha256sum --check
  chmod u+x "$tmp/rustup-init"
  "$tmp/rustup-init" -y --no-modify-path --default-toolchain none
fi

if [[ ! -x "$bin/wasm-bindgen" ]]; then
  archive="wasm-bindgen-$bindgen-x86_64-unknown-linux-musl.tar.gz"
  url="https://github.com/wasm-bindgen/wasm-bindgen/releases/download/$bindgen/$archive"
  download "$url" "$tmp/$archive"
  download "$url.sha256sum" "$tmp/$archive.sha256sum"
  printf '%s  %s\n' "$(awk '{print $1}' "$tmp/$archive.sha256sum")" "$tmp/$archive" | sha256sum --check
  tar -xzf "$tmp/$archive" --strip-components=1 -C "$bin" "wasm-bindgen-$bindgen-x86_64-unknown-linux-musl/wasm-bindgen"
fi

npm run cad:engine
npm run build -- --require-cad
