import json
import csv
import os
import glob

# 라벨 매핑 정의
LEVEL1_TYPE_TO_LABEL = {
    1: "IN",  # 비난혐오차별
    2: "SE",  # 선정
    7: "AD",  # 스팸및광고
    3: "IN",  # 욕설
    5: "VI",  # 범죄
    4: "VI",  # 폭력
}

def convert_json_files_to_csv(json_folder_path, output_csv_file, append_mode=False):
    """
    JSON 파일들이 있는 폴더를 스캔해서 하나의 CSV 파일로 변환
    
    Args:
        json_folder_path: JSON 파일들이 있는 폴더 경로
        output_csv_file: 출력할 CSV 파일 경로
        append_mode: True면 기존 파일에 추가, False면 새 파일 생성
    """
    
    # JSON 파일들 찾기
    json_pattern = os.path.join(json_folder_path, "*.json")
    json_files = glob.glob(json_pattern)
    
    if not json_files:
        print(f"폴더 '{json_folder_path}'에서 JSON 파일을 찾을 수 없습니다.")
        return
    
    csv_data = []
    processed_files = 0
    skipped_files = 0
    
    print(f"총 {len(json_files)}개의 JSON 파일을 처리합니다")
    
    for json_file in json_files:
        try:
            with open(json_file, 'r', encoding='utf-8') as f:
                data = json.load(f)
            
            # data 배열에서 각 항목 처리
            for item in data.get('data', []):
                text = item.get('instruct_text', '').strip()
                labels = item.get('labels', [])
                
                if not text or not labels:
                    continue
                
                # 첫 번째 라벨의 level1_type 사용
                level1_type = labels[0].get('level1_type')
                label = LEVEL1_TYPE_TO_LABEL.get(level1_type)
                
                if label:  # 매핑된 라벨이 있는 경우만 추가
                    csv_data.append([text, label])
            
            processed_files += 1
            
        except Exception as e:
            print(f"파일 처리 실패: {json_file} - {e}")
            skipped_files += 1
    
    # 파일 모드 결정
    mode = 'a' if append_mode else 'w'
    write_header = not (append_mode and os.path.exists(output_csv_file))
    
    # CSV 파일로 저장
    with open(output_csv_file, mode, encoding='utf-8', newline='') as f:
        writer = csv.writer(f)
        # 헤더 작성 (새 파일이거나 append 모드에서 파일이 없는 경우)
        if write_header:
            writer.writerow(['text', 'label'])
        # 데이터 작성
        writer.writerows(csv_data)
    
    print(f"\n변환 완료!")
    print(f"처리된 파일: {processed_files}개")
    print(f"실패한 파일: {skipped_files}개")
    print(f"{'추가된' if append_mode else '총'} 데이터: {len(csv_data)}개")
    print(f"저장 위치: {output_csv_file}")
    
    # 라벨별 분포 출력 (현재 처리한 데이터만)
    label_counts = {}
    for _, label in csv_data:
        label_counts[label] = label_counts.get(label, 0) + 1
    
    print(f"\n현재 처리된 라벨별 분포:")
    label_names = {
        "IN": "욕/비난", 
        "VI": "폭력/범죄",
        "AD": "광고/봇/도박", 
        "SE": "선정"
    }
    
    for label in ["IN", "VI", "AD", "SE"]:
        count = label_counts.get(label, 0)
        if count > 0:
            print(f"  {label} ({label_names[label]}): {count}개")

def convert_specific_files_to_csv(json_file_list, output_csv_file):
    """
    특정 JSON 파일 리스트를 CSV로 변환
    
    Args:
        json_file_list: JSON 파일 경로들의 리스트
        output_csv_file: 출력할 CSV 파일 경로
    """
    
    csv_data = []
    processed_files = 0
    
    print(f"총 {len(json_file_list)}개의 파일을 처리합니다...")
    
    for json_file in json_file_list:
        if not os.path.exists(json_file):
            print(f"파일이 존재하지 않음: {json_file}")
            continue
            
        try:
            with open(json_file, 'r', encoding='utf-8') as f:
                data = json.load(f)
            
            for item in data.get('data', []):
                text = item.get('instruct_text', '').strip()
                labels = item.get('labels', [])
                
                if not text or not labels:
                    continue
                
                level1_type = labels[0].get('level1_type')
                label = LEVEL1_TYPE_TO_LABEL.get(level1_type)
                
                if label:
                    csv_data.append([text, label])
            
            processed_files += 1
            print(f"처리 완료: {os.path.basename(json_file)}")
            
        except Exception as e:
            print(f"파일 처리 실패: {json_file} - {e}")
    
    # CSV 저장
    with open(output_csv_file, 'w', encoding='utf-8', newline='') as f:
        writer = csv.writer(f)
        writer.writerow(['text', 'label'])
        writer.writerows(csv_data)
    
    print(f"\n변환 완료! {len(csv_data)}개 데이터가 {output_csv_file}에 저장됨")

def convert_multiple_categories_to_csv(categories_dict, output_csv_file):
    """
    여러 카테고리 폴더를 하나의 CSV 파일로 통합
    
    Args:
        categories_dict: {카테고리명: 폴더경로} 딕셔너리
        output_csv_file: 출력할 CSV 파일 경로
    """
    
    first_category = True
    total_data_count = 0
    
    for category_name, folder_path in categories_dict.items():
        print(f"\n=== {category_name} 카테고리 처리 중 ===")
        
        if os.path.exists(folder_path):
            convert_json_files_to_csv(folder_path, output_csv_file, append_mode=not first_category)
            first_category = False
        else:
            print(f"폴더가 존재하지 않음: {folder_path}")
    
    # 최종 통계 출력
    if os.path.exists(output_csv_file):
        with open(output_csv_file, 'r', encoding='utf-8') as f:
            reader = csv.reader(f)
            next(reader)
            total_data_count = sum(1 for _ in reader)
        
        print(f"\n=== 최종 통합 결과 ===")
        print(f"총 데이터 개수: {total_data_count}개")
        print(f"저장 파일: {output_csv_file}")

# 사용 예시
if __name__ == "__main__":
    
    # 방법 1: 여러 카테고리 폴더를 하나의 CSV로 통합
    print("=== 여러 카테고리 통합 변환 ===")
    categories = {
        "비난혐오차별": "./TL_2. 유해질의 데이터_비난혐오차별/",
        "선정": "./TL_2. 유해질의 데이터_선정/", 
        "스팸광고": "./TL_2. 유해질의 데이터_스팸및광고/",
        "욕설": "./TL_2. 유해질의 데이터_욕설/",
        "폭력": "./TL_2. 유해질의 데이터_폭력/",
        "범죄": "./TL_2. 유해질의 데이터_범죄/"
    }
    convert_multiple_categories_to_csv(categories, "complete_dataset.csv")