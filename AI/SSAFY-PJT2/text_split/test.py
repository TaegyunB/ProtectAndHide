from kss import split_sentences
from text_split import segment_with_spans

txt = """
애초 이 안건을 조사했던 조사총괄과는 1안(인용)과 2안(기각 후 의견표명)을 명기해 담당 소위원회인 침해구제제1위원회(침해1소위, 소위원장 김용원 상임위원)에 올린 것으로 확인됐다. 침해1소위에서 이 안건을 전원위에 회부한 것은 올해 1월이다. 하지만 인권위 내부에서는 결정문 초안에 쓴 내용을 내부망에 공개한 게 인격권 침해라며 전원위에 회부해 심의하는 것 자체가 넌센스라는 비판이 나온다. 공무상 직무 관련 문제로 논란은 될 수 있어도 인격권 침해는 과하다는 것이다.
"""

# txt를 kss의 split_sentences로 분리하는 예시
spans, t_split, t_align, t_total = segment_with_spans(txt, split_sentences)

print(f"문장분리: {t_split:.4f}s, 스팬정렬: {t_align:.4f}s, 전체: {t_total:.4f}s\n")
for i, s in enumerate(spans):
    print(f"[{i:02d}] ({s['start']},{s['end']}) {repr(s['text'])}")
