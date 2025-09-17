import pandas as pd
import os
import glob

def merge_separated_csv_files(input_dir='separated_labels', output_file='merged_multilabel_data.csv'):
    """separated_labels 폴더의 모든 CSV 파일을 하나로 병합"""
    
    print(f"CSV 파일 병합 시작")
    print(f"입력 폴더: {input_dir}")
    print(f"출력 파일: {output_file}")
    print("=" * 50)
    
    # 폴더 존재 확인
    if not os.path.exists(input_dir):
        print(f"폴더를 찾을 수 없습니다: {input_dir}")
        return None
    
    # CSV 파일 목록 가져오기
    csv_pattern = os.path.join(input_dir, "*.csv")
    csv_files = glob.glob(csv_pattern)
    
    # summary 파일 제외
    csv_files = [f for f in csv_files if 'summary' not in os.path.basename(f).lower()]
    
    if not csv_files:
        print("CSV 파일을 찾을 수 없습니다.")
        return None
    
    print(f"발견된 CSV 파일: {len(csv_files)}개")
    
    # 모든 CSV 파일 읽어서 병합
    all_dataframes = []
    total_rows = 0
    
    for csv_file in sorted(csv_files):
        filename = os.path.basename(csv_file)
        
        try:
            df = pd.read_csv(csv_file, encoding='utf-8-sig')
            
            # 파일이 비어있지 않으면 추가
            if len(df) > 0:
                all_dataframes.append(df)
                total_rows += len(df)
                print(f"  {filename:25s}: {len(df):4d}개 행")
            else:
                print(f"  {filename:25s}: 빈 파일 (건너뜀)")
                
        except Exception as e:
            print(f"  {filename:25s}: 오류 - {e}")
    
    # 데이터프레임 병합
    if all_dataframes:
        merged_df = pd.concat(all_dataframes, ignore_index=True)
        
        # 중복 제거 (텍스트 기준)
        before_dedup = len(merged_df)
        merged_df = merged_df.drop_duplicates(subset=['text'], keep='first')
        after_dedup = len(merged_df)
        
        # 결과 저장 (기존 파일 덮어쓰기)
        merged_df.to_csv(output_file, index=False, encoding='utf-8-sig')
        
        print("=" * 50)
        print(f"병합 완료!")
        print(f"총 입력 행수: {total_rows:,}개")
        print(f"중복 제거 전: {before_dedup:,}개")
        print(f"중복 제거 후: {after_dedup:,}개")
        print(f"제거된 중복: {before_dedup - after_dedup:,}개")
        print(f"최종 파일: {output_file}")
        
        # 컬럼 정보 출력
        print(f"\n컬럼 정보:")
        print(f"컬럼명: {list(merged_df.columns)}")
        print(f"데이터 형태: {merged_df.shape}")
        
        # 라벨 분포 확인 (다중 라벨인 경우)
        label_columns = ['CLEAN', 'IN', 'SE', 'AD', 'VI', 'PO']
        existing_labels = [col for col in label_columns if col in merged_df.columns]
        
        if existing_labels:
            print(f"\n라벨 분포:")
            for col in existing_labels:
                if merged_df[col].dtype in ['int64', 'float64']:
                    count = merged_df[col].sum()
                    percentage = (count / len(merged_df)) * 100
                    print(f"  {col}: {count:4d}개 ({percentage:5.1f}%)")
        
        return merged_df
    
    else:
        print("병합할 데이터가 없습니다.")
        return None

def merge_with_custom_settings(input_dir='separated_labels', 
                              output_file='merged_data.csv',
                              remove_duplicates=True,
                              sort_by_column=None):
    """커스텀 설정으로 CSV 파일 병합"""
    
    # 기본 병합
    merged_df = merge_separated_csv_files(input_dir, output_file)
    
    if merged_df is None:
        return None
    
    # 추가 처리
    if sort_by_column and sort_by_column in merged_df.columns:
        merged_df = merged_df.sort_values(by=sort_by_column)
        print(f"\n{sort_by_column} 컬럼으로 정렬 완료")
    
    # 재저장
    merged_df.to_csv(output_file, index=False, encoding='utf-8-sig')
    
    return merged_df

# 실행 함수들
def main():
    """기본 실행"""
    # separated_labels 폴더의 모든 CSV를 merged_multilabel_data.csv로 병합
    result = merge_separated_csv_files()
    return result

def main_custom(output_name='complete_multilabel_dataset.csv'):
    """커스텀 출력 파일명으로 실행"""
    result = merge_separated_csv_files(output_file=output_name)
    return result

def quick_merge():
    """빠른 병합 (로그 최소화)"""
    csv_files = glob.glob('separated_labels/*.csv')
    csv_files = [f for f in csv_files if 'summary' not in os.path.basename(f).lower()]
    
    if not csv_files:
        print("CSV 파일 없음")
        return None
    
    dfs = []
    for file in csv_files:
        try:
            df = pd.read_csv(file, encoding='utf-8-sig')
            if len(df) > 0:
                dfs.append(df)
        except:
            continue
    
    if dfs:
        merged = pd.concat(dfs, ignore_index=True)
        merged = merged.drop_duplicates(subset=['text'], keep='first')
        merged.to_csv('merged_data.csv', index=False, encoding='utf-8-sig')
        print(f"병합 완료: {len(merged)}개 행")
        return merged
    
    return None

# 실행
if __name__ == "__main__":
    # 기본 실행
    result = main()
    
    # 또는 커스텀 파일명으로 실행
    # result = main_custom('my_merged_data.csv')
    
    # 또는 빠른 병합
    # result = quick_merge()

print("CSV 병합 스크립트 로드 완료")
print("실행 옵션:")
print("  main() - 기본 병합")
print("  main_custom('파일명.csv') - 커스텀 파일명")
print("  quick_merge() - 빠른 병합")