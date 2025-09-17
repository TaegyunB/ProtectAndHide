#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
사용법:
  python extract_sentences_from_dir.py <input_dir> [output_csv] [max_files]
예시:
  python extract_sentences_from_dir.py ./data sentences.csv 100

설명:
- <input_dir> 아래 모든 하위 폴더를 재귀적으로 순회.
- .json 파일을 사전식(알파벳) 정렬 후 앞에서부터 최대 max_files(기본 100)개만 처리.
- 각 JSON에서 키 "sentence"에 해당하는 모든 문자열을 찾아 CSV에 한 줄씩 기록.
- CSV는 헤더가 'sentence' 하나뿐.
"""

import os
import sys
import json
import csv
import unicodedata

def iter_sentences(node):
    """JSON 트리 어디에 있든 키가 'sentence'이고 값이 문자열이면 수집."""
    if isinstance(node, dict):
        for k, v in node.items():
            if k == "sentence" and isinstance(v, str):
                yield v
            else:
                yield from iter_sentences(v)
    elif isinstance(node, list):
        for item in node:
            yield from iter_sentences(item)

def main():
    in_dir = sys.argv[1] if len(sys.argv) > 1 else "."
    out_csv = sys.argv[2] if len(sys.argv) > 2 else "sentences.csv"
    try:
        max_files = int(sys.argv[3]) if len(sys.argv) > 3 else 30
    except ValueError:
        max_files = 100

    # 디렉터리 내 JSON 파일 경로 수집
    json_paths = []
    for root, _, files in os.walk(in_dir):
        for name in files:
            if name.lower().endswith(".json"):
                json_paths.append(os.path.join(root, name))

    # 결정적 처리를 위해 경로 정렬 후 상위 max_files만
    json_paths.sort()
    json_paths = json_paths[:max_files]

    # CSV 작성
    with open(out_csv, "w", encoding="utf-8-sig", newline="") as fw:
        writer = csv.writer(fw)
        writer.writerow(["sentence"])

        for p in json_paths:
            try:
                with open(p, "r", encoding="utf-8") as fr:
                    data = json.load(fr)
            except Exception:
                # 깨진 JSON은 건너뜀
                continue

            for s in iter_sentences(data):
                # 필요 시 정규화(NFKC). 원문 그대로 원하면 다음 두 줄 제거.
                s_norm = unicodedata.normalize("NFKC", s)
                writer.writerow([s_norm])

if __name__ == "__main__":
    main()
