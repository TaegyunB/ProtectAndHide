import sys
import os

def clean_csv_commas(input_file, output_file=None):
    """
    CSV 파일에서 각 라인의 마지막 쉼표를 제외한 나머지 쉼표 제거
    """
    
    if output_file is None:
        # 입력 파일명에 _cleaned 추가
        name, ext = os.path.splitext(input_file)
        output_file = f"{name}_cleaned{ext}"
    
    try:
        with open(input_file, 'r', encoding='utf-8') as infile:
            lines = infile.readlines()
    except UnicodeDecodeError:
        with open(input_file, 'r', encoding='cp949') as infile:
            lines = infile.readlines()
    
    cleaned_lines = []
    processed_count = 0
    
    for line_num, line in enumerate(lines, 1):
        line = line.rstrip('\n\r')  # 개행문자 제거
        
        # 쉼표 개수 확인
        comma_count = line.count(',')
        
        if comma_count >= 2:
            # 마지막 쉼표의 위치 찾기
            last_comma_pos = line.rfind(',')
            
            # 마지막 쉼표 이전 부분에서 모든 쉼표 제거
            before_last_comma = line[:last_comma_pos].replace(',', '')
            after_last_comma = line[last_comma_pos:]
            
            # 결합
            cleaned_line = before_last_comma + after_last_comma
            cleaned_lines.append(cleaned_line)
            processed_count += 1
            
            print(f"라인 {line_num}: {comma_count}개 쉼표 → 1개로 정리")
        else:
            # 쉼표가 1개 이하면 그대로 유지
            cleaned_lines.append(line)
    
    # 결과 파일 저장
    with open(output_file, 'w', encoding='utf-8') as outfile:
        for line in cleaned_lines:
            outfile.write(line + '\n')
    
    print(f"\n처리 완료:")
    print(f"  입력: {input_file}")
    print(f"  출력: {output_file}")
    print(f"  전체 라인: {len(lines)}개")
    print(f"  처리된 라인: {processed_count}개")

def preview_changes(input_file, max_preview=5):
    """
    변경될 내용 미리보기
    """
    try:
        with open(input_file, 'r', encoding='utf-8') as infile:
            lines = infile.readlines()
    except UnicodeDecodeError:
        with open(input_file, 'r', encoding='cp949') as infile:
            lines = infile.readlines()
    
    print("변경 예시 미리보기:")
    print("=" * 80)
    
    preview_count = 0
    
    for line_num, line in enumerate(lines, 1):
        line = line.rstrip('\n\r')
        comma_count = line.count(',')
        
        if comma_count >= 2 and preview_count < max_preview:
            last_comma_pos = line.rfind(',')
            before_last_comma = line[:last_comma_pos].replace(',', '')
            after_last_comma = line[last_comma_pos:]
            cleaned_line = before_last_comma + after_last_comma
            
            print(f"라인 {line_num}:")
            print(f"  원본: {line}")
            print(f"  정리: {cleaned_line}")
            print()
            
            preview_count += 1
    
    if preview_count == 0:
        print("처리할 라인이 없습니다 (쉼표 2개 이상인 라인 없음)")

def main():
    # ========== 파일명 설정 구간 ==========
    input_file = 'extracted_data.csv'  # 여기에 처리할 CSV 파일명 입력
    output_file = 'no_comma.csv'  # None이면 자동으로 _cleaned 추가됨
    preview_mode = False  # True로 설정하면 미리보기만 실행
    # ===================================
    
    # 명령행 인수가 있으면 우선 사용
    if len(sys.argv) >= 2:
        input_file = sys.argv[1]
        
        if len(sys.argv) >= 3:
            if sys.argv[2] == '--preview':
                preview_mode = True
            else:
                output_file = sys.argv[2]
    
    if not os.path.exists(input_file):
        print(f"파일을 찾을 수 없습니다: {input_file}")
        return
    
    try:
        if preview_mode:
            preview_changes(input_file)
        else:
            clean_csv_commas(input_file, output_file)
    except Exception as e:
        print(f"오류 발생: {e}")

if __name__ == "__main__":
    main()