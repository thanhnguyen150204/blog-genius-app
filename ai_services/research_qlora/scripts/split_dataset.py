"""
Module: split_dataset.py
Description: Splits cleaned task datasets with a fixed seed into train / (optional) val / test JSONL files.
             Supports --v2 (train_v2/test_v2) or single-input mode (--input, --prefix, --val-ratio, --test-ratio).
"""

import argparse
import json
import random
from pathlib import Path


def _write_jsonl(path: Path, rows: list[dict]) -> None:
    with path.open("w", encoding="utf-8") as f:
        for row in rows:
            f.write(json.dumps(row, ensure_ascii=False) + "\n")
    print(f"[SUCCESS] Wrote {len(rows)} samples to {path}")


def split(
    data_dir: Path,
    seed: int = 42,
    v2: bool = False,
    input_file: Path | None = None,
    prefix: str = "",
    val_ratio: float = 0.0,
    test_ratio: float = 0.10,
):
    if input_file is not None:
        files = [input_file]
        out_dir = input_file.parent if str(data_dir) == "../data/" else data_dir
    else:
        files = [data_dir / "keyword_research.jsonl", data_dir / "content_brief.jsonl"]
        out_dir = data_dir

    out_dir.mkdir(parents=True, exist_ok=True)

    samples = []
    for f in files:
        if not f.exists():
            print(f"[WARN] File not found: {f}")
            continue
        with f.open("r", encoding="utf-8") as fh:
            for line in fh:
                line = line.strip()
                if line:
                    samples.append(json.loads(line))

    if not samples:
        print("[ERROR] No samples found. Run validate_dataset.py first.")
        return

    random.seed(seed)
    random.shuffle(samples)

    total = len(samples)
    test_count = max(1, round(total * test_ratio)) if test_ratio > 0 else 0
    val_count = max(1, round(total * val_ratio)) if val_ratio > 0 else 0
    train_count = total - val_count - test_count

    train = samples[:train_count]
    val = samples[train_count : train_count + val_count]
    test = samples[train_count + val_count :]

    suffix = f"_{prefix}" if prefix else ("_v2" if v2 else "")
    _write_jsonl(out_dir / f"train{suffix}.jsonl", train)
    if val:
        _write_jsonl(out_dir / f"val{suffix}.jsonl", val)
    if test:
        _write_jsonl(out_dir / f"test{suffix}.jsonl", test)

    print(
        f"[INFO] Dataset split complete: {len(train)} train | {len(val)} val | "
        f"{len(test)} test | {total} total"
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Split dataset into train, val, and test sets")
    parser.add_argument("--data-dir", default="../data/", help="Directory containing cleaned JSONL files")
    parser.add_argument("--input", default="", help="Optional single cleaned JSONL file to split")
    parser.add_argument("--prefix", default="", help="Optional output filename suffix (e.g. kw_vi -> train_kw_vi.jsonl)")
    parser.add_argument("--val-ratio", type=float, default=0.0, help="Validation split ratio (default: 0.0)")
    parser.add_argument("--test-ratio", type=float, default=0.10, help="Test split ratio (default: 0.10)")
    parser.add_argument("--seed", type=int, default=42, help="Random seed for reproducibility")
    parser.add_argument("--v2", action="store_true", help="Output as train_v2.jsonl / test_v2.jsonl")
    args = parser.parse_args()
    split(
        Path(args.data_dir),
        seed=args.seed,
        v2=args.v2,
        input_file=Path(args.input) if args.input else None,
        prefix=args.prefix,
        val_ratio=args.val_ratio,
        test_ratio=args.test_ratio,
    )
