import pandas as pd
import os
from collections import defaultdict

def analyze_separated_files(directory_path='separated_labels'):
    """separated_labels 디렉토리의 각 조합별 파일을 분석"""
    
    if not os.path.exists(directory_path):
        print(f"디렉토리를 찾을 수 없습니다: {directory_path}")
        return None
    
    print("=" * 60)
    print("조합별 파일 분석 결과")
    print("=" * 60)
    
    # CSV 파일 목록 가져오기
    csv_files = [f for f in os.listdir(directory_path) if f.endswith('.csv')]
    
    if not csv_files:
        print("CSV 파일이 없습니다.")
        return None
    
    # 결과 저장용
    analysis_results = []
    total_samples = 0
    
    print(f"발견된 파일 수: {len(csv_files)}개\n")
    
    # 각 파일 분석
    for filename in sorted(csv_files):
        filepath = os.path.join(directory_path, filename)
        combination = filename.replace('.csv', '')
        
        try:
            df = pd.read_csv(filepath, encoding='utf-8-sig')
            sample_count = len(df)
            total_samples += sample_count
            
            analysis_results.append({
                'combination': combination,
                'filename': filename,
                'count': sample_count
            })
            
            print(f"{combination:20s}: {sample_count:5d}개 샘플")
            
        except Exception as e:
            print(f"{filename} 읽기 실패: {e}")
    
    # 요약 통계
    print("\n" + "=" * 60)
    print("요약 통계")
    print("=" * 60)
    print(f"총 조합 수: {len(analysis_results)}개")
    print(f"총 샘플 수: {total_samples:,}개")
    
    if analysis_results:
        # 가장 많은/적은 조합
        max_result = max(analysis_results, key=lambda x: x['count'])
        min_result = min(analysis_results, key=lambda x: x['count'])
        avg_count = total_samples / len(analysis_results)
        
        print(f"평균 샘플 수: {avg_count:.1f}개")
        print(f"최대 조합: {max_result['combination']} ({max_result['count']:,}개)")
        print(f"최소 조합: {min_result['combination']} ({min_result['count']:,}개)")
    
    # 개별 라벨 출현 빈도 분석
    print("\n" + "=" * 60)
    print("개별 라벨 출현 빈도")
    print("=" * 60)
    
    label_counts = defaultdict(int)
    
    for result in analysis_results:
        combination = result['combination']
        count = result['count']
        
        if combination == 'NO_LABEL':
            continue
            
        # 조합에서 개별 라벨 추출
        labels = combination.split('_')
        for label in labels:
            label_counts[label] += count
    
    # 라벨별 정렬 출력
    for label in sorted(label_counts.keys()):
        count = label_counts[label]
        percentage = (count / total_samples) * 100
        print(f"{label:6s}: {count:6,}개 ({percentage:5.1f}%)")
    
    return analysis_results

def save_analysis_report(analysis_results, output_file='label_analysis_report.txt'):
    """분석 결과를 텍스트 파일로 저장"""
    
    if not analysis_results:
        return
    
    total_samples = sum(result['count'] for result in analysis_results)
    
    with open(output_file, 'w', encoding='utf-8') as f:
        f.write("조합별 파일 분석 보고서\n")
        f.write("=" * 60 + "\n\n")
        
        # 조합별 상세
        f.write("조합별 샘플 수:\n")
        f.write("-" * 40 + "\n")
        for result in sorted(analysis_results, key=lambda x: x['count'], reverse=True):
            percentage = (result['count'] / total_samples) * 100
            f.write(f"{result['combination']:20s}: {result['count']:5d}개 ({percentage:5.1f}%)\n")
        
        f.write(f"\n총 조합 수: {len(analysis_results)}개\n")
        f.write(f"총 샘플 수: {total_samples:,}개\n")
    
    print(f"\n분석 보고서 저장: {output_file}")

if __name__ == "__main__":
    # 기본 실행
    results = analyze_separated_files()
    
    # 보고서 저장
    if results:
        save_analysis_report(results)