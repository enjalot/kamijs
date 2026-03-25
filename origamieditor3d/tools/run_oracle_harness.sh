#!/bin/sh
set -eu

ROOT="$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)"
BUILD_DIR="$ROOT/build/oracle-classes"
SOURCE_LIST="$ROOT/build/oracle-sources.list"

mkdir -p "$BUILD_DIR"
find "$ROOT/origamieditor3d" -name '*.java' | LC_ALL=C sort > "$SOURCE_LIST"
javac -d "$BUILD_DIR" @"$SOURCE_LIST"
java -cp "$BUILD_DIR:$ROOT" origamieditor3d.origami.OracleHarness "$@"