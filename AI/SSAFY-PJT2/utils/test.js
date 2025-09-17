// 모든 이미지 강제 블러 (// 강력한 이미지 + 텍스트 블러 스크립트
(function() {
    'use strict';
    
function createStyles() {
    const existingStyle = document.getElementById('universal-blur-filter');
    if (existingStyle) existingStyle.remove();
    
    const style = document.createElement('style');
    style.id = 'universal-blur-filter';
    style.textContent = `
        /* 이미지 블러 - CSS 호버도 병행 */
        img.blur-img {
            filter: blur(20px) !important;
            -webkit-filter: blur(20px) !important;
            transition: filter 0.3s ease !important;
            cursor: pointer !important;
        }
        
        img.blur-img:hover {
            filter: none !important;
            -webkit-filter: none !important;
        }
        
        img.blur-img-safe {
            transition: filter 0.3s ease !important;
        }
        
        /* 텍스트 블러 - 번짐 완전 차단 */
        .blur-text,
        .blur-text[style],
        .blur-text[class*="blur"] {
            background-color: #e0e0e0 !important;
            color: transparent !important;
            text-shadow: none !important;
            cursor: pointer !important;
            user-select: none !important;
            transition: all 0.3s ease !important;
            border-radius: 2px !important;
            overflow: hidden !important;
        }
        
        .blur-text:hover,
        .blur-text[style]:hover,
        .blur-text[class*="blur"]:hover {
            background-color: transparent !important;
            color: initial !important;
            user-select: auto !important;
        }
        
        .blur-text-safe,
        .blur-text-safe[style],
        .blur-text-safe[class*="safe"] {
            background-color: transparent !important;
            color: initial !important;
            user-select: auto !important;
        }
        
        /* 유튜브 썸네일 호버 자동재생만 차단 (동영상 재생은 허용) */
        ytd-rich-grid-media:hover ytd-video-preview,
        ytd-compact-video-renderer:hover ytd-video-preview,
        .ytd-rich-grid-renderer:hover ytd-video-preview {
            display: none !important;
        }
        
        /* 유튜브 썸네일 블러 처리를 위한 부모 호버 */
        ytd-rich-grid-media:hover img.blur-img,
        ytd-compact-video-renderer:hover img.blur-img,
        .ytd-rich-grid-renderer:hover img.blur-img,
        #dismissible:hover img.blur-img {
            filter: none !important;
            -webkit-filter: none !important;
        }
    `;
    
    document.head.appendChild(style);
    console.log('블러 스타일 적용');
}

    function blurAllImages() {
    const images = document.querySelectorAll('img');
    let count = 0;
    
    images.forEach(img => {
        if (!img.dataset.blurProcessed) {
            // 기존 스타일 백업
            img.dataset.originalFilter = img.style.filter || '';
            img.dataset.originalTransition = img.style.transition || '';
            
            // 강제 스타일 적용
            img.classList.add('blur-img');
            img.style.setProperty('filter', 'blur(20px)', 'important');
            img.style.setProperty('transition', 'filter 0.3s ease', 'important');
            img.style.setProperty('cursor', 'pointer', 'important');
            
            // 처리됨 표시
            img.dataset.blurProcessed = 'true';
            
            // 이벤트 리스너 (중복 방지)
            if (!img.dataset.eventsAdded) {
                // img 자체 호버 효과
                img.addEventListener('mouseenter', function() {
                    if (this.classList.contains('blur-img')) {
                        this.style.setProperty('filter', 'none', 'important');
                    }
                });
                
                img.addEventListener('mouseleave', function() {
                    if (this.classList.contains('blur-img')) {
                        this.style.setProperty('filter', 'blur(20px)', 'important');
                    }
                });
                
                // 클릭으로 완전 해제
                img.addEventListener('click', function(e) {
                    e.preventDefault();
                    this.classList.remove('blur-img');
                    this.classList.add('blur-img-safe');
                    this.style.setProperty('filter', this.dataset.originalFilter || 'none', 'important');
                });
                
                img.dataset.eventsAdded = 'true';
            }
            
            // 부모 요소 처리 부분을 이렇게 수정
const parent = img.parentElement;
if (parent && !parent.dataset.imgParentProcessed) {
    // 여러 부모 레벨까지 확인
    let currentParent = parent;
    for (let i = 0; i < 3; i++) { // 최대 3레벨 부모까지
        if (currentParent) {
            currentParent.addEventListener('mouseenter', function() {
                const childImgs = this.querySelectorAll('img.blur-img');
                childImgs.forEach(childImg => {
                    childImg.style.setProperty('filter', 'none', 'important');
                });
            });
            
            currentParent.addEventListener('mouseleave', function() {
                const childImgs = this.querySelectorAll('img.blur-img');
                childImgs.forEach(childImg => {
                    childImg.style.setProperty('filter', 'blur(20px)', 'important');
                });
            });
            
            currentParent.addEventListener('click', function(e) {
                const childImgs = this.querySelectorAll('img.blur-img');
                if (childImgs.length > 0) {
                    e.preventDefault();
                    childImgs.forEach(childImg => {
                        childImg.classList.remove('blur-img');
                        childImg.classList.add('blur-img-safe');
                        childImg.style.setProperty('filter', childImg.dataset.originalFilter || 'none', 'important');
                    });
                }
            });
            
            currentParent = currentParent.parentElement;
        }
    }
    
    parent.dataset.imgParentProcessed = 'true';
}
            
            count++;
        }
    });
    
    return count;
}


function blurAllTexts() {
    let count = 0;
    
    const allElements = document.querySelectorAll('*');
    
    allElements.forEach(element => {
        // 이미 처리된 요소 건너뛰기
        if (element.classList.contains('blur-text') || 
            element.classList.contains('blur-text-safe')) {
            return;
        }
        
        // 제외할 태그들
        const excludeTags = [
            'SCRIPT', 'STYLE', 'HEAD', 'META', 'LINK', 'TITLE',
            'INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'
            // H1~H6 제거 (제목도 블러 처리하기 위해)
        ];
        if (excludeTags.includes(element.tagName)) {
            return;
        }
        
        // 유튜브 커스텀 요소들 제외
        if (element.tagName.startsWith('YT-') || 
            element.tagName.startsWith('YTD-') ||
            element.tagName.startsWith('YTMUSIC-')) {
            return;
        }
        
        // 조회수와 게시일만 선별적으로 제외 (메타데이터만)
        if (element.classList.contains('yt-content-metadata-view-model__metadata-text')) {
            return;
        }
        
        // 버튼 역할을 하는 요소들 제외
        if (element.getAttribute('role') === 'button' ||
            element.getAttribute('aria-label') ||
            element.classList.contains('btn') ||
            element.classList.contains('button') ||
            element.hasAttribute('onclick') ||
            element.style.cursor === 'pointer' ||
            element.closest('button, [role="button"]')) {
            return;
        }
        
        // UI 요소만 제외 (제목/채널 관련 제거)
        const excludeClassPatterns = [
            'yt-spec-',
            'ytd-',
            'icon',
            'button',
            'btn'
            // 'title', 'heading', 'video-title', 'channel' 제거
        ];
        
        const hasExcludeClass = excludeClassPatterns.some(pattern => 
            Array.from(element.classList).some(className => 
                className.toLowerCase().includes(pattern.toLowerCase())
            )
        );
        
        if (hasExcludeClass) {
            return;
        }
        
        // 버튼 관련 role만 제외 (text, heading 제거)
        if (element.getAttribute('role') === 'button' ||
            element.getAttribute('role') === 'banner') {
            return;
        }
        
        // 이미지가 포함된 요소 제외
        if (element.querySelector('img')) {
            return;
        }
        
        // 나머지 로직은 동일...
        const hasDirectText = Array.from(element.childNodes).some(node => 
            node.nodeType === Node.TEXT_NODE && node.textContent.trim().length > 1
        );
        
        if (hasDirectText && element.children.length <= 2) {
            const text = element.textContent.trim();
            
            if (text.length > 1 && 
                !/^[\s\-\+\*\/\=\|\\\[\]\(\)\{\}\<\>\!\@\#\$\%\^\&\d]*$/.test(text)) {
                
                element.classList.add('blur-text');
                
                if (!element.dataset.blurEventAdded) {
                    element.addEventListener('click', function(e) {
                        e.preventDefault();
                        e.stopPropagation();
                        this.classList.remove('blur-text');
                        this.classList.add('blur-text-safe');
                        console.log('텍스트 블러 해제:', this.textContent.substring(0, 20));
                    });
                    element.dataset.blurEventAdded = 'true';
                }
                
                count++;
            }
        }
    });
    
    return count;
}
    
function observeNewContent() {
    const observer = new MutationObserver(mutations => {
        let hasNewContent = false;
        
        mutations.forEach(mutation => {
            mutation.addedNodes.forEach(node => {
                if (node.nodeType === 1) { // Element 노드
                    // 새 이미지 처리 - 직접 IMG 태그
                    if (node.tagName === 'IMG') {
                        if (!node.dataset.blurProcessed) {
                            node.dataset.originalFilter = node.style.filter || '';
                            node.classList.add('blur-img');
                            node.style.setProperty('filter', 'blur(20px)', 'important');
                            node.style.setProperty('transition', 'filter 0.3s ease', 'important');
                            node.style.setProperty('cursor', 'pointer', 'important');
                            node.dataset.blurProcessed = 'true';
                            
                            if (!node.dataset.eventsAdded) {
                                node.addEventListener('mouseenter', function() {
                                    if (this.classList.contains('blur-img')) {
                                        this.style.setProperty('filter', 'none', 'important');
                                    }
                                });
                                
                                node.addEventListener('mouseleave', function() {
                                    if (this.classList.contains('blur-img')) {
                                        this.style.setProperty('filter', 'blur(20px)', 'important');
                                    }
                                });
                                
                                node.addEventListener('click', function(e) {
                                    e.preventDefault();
                                    this.classList.remove('blur-img');
                                    this.classList.add('blur-img-safe');
                                    this.style.setProperty('filter', this.dataset.originalFilter || 'none', 'important');
                                });
                                
                                node.dataset.eventsAdded = 'true';
                            }
                            
                            hasNewContent = true;
                        }
                    }
                    
                    // 새로 추가된 요소 내부 처리
                    if (node.querySelectorAll) {
                        // 새 이미지들 처리
                        const newImages = node.querySelectorAll('img');
                        newImages.forEach(img => {
                            if (!img.dataset.blurProcessed) {
                                img.dataset.originalFilter = img.style.filter || '';
                                img.classList.add('blur-img');
                                img.style.setProperty('filter', 'blur(20px)', 'important');
                                img.style.setProperty('transition', 'filter 0.3s ease', 'important');
                                img.style.setProperty('cursor', 'pointer', 'important');
                                img.dataset.blurProcessed = 'true';
                                
                                if (!img.dataset.eventsAdded) {
                                    img.addEventListener('mouseenter', function() {
                                        if (this.classList.contains('blur-img')) {
                                            this.style.setProperty('filter', 'none', 'important');
                                        }
                                    });
                                    
                                    img.addEventListener('mouseleave', function() {
                                        if (this.classList.contains('blur-img')) {
                                            this.style.setProperty('filter', 'blur(20px)', 'important');
                                        }
                                    });
                                    
                                    img.addEventListener('click', function(e) {
                                        e.preventDefault();
                                        this.classList.remove('blur-img');
                                        this.classList.add('blur-img-safe');
                                        this.style.setProperty('filter', this.dataset.originalFilter || 'none', 'important');
                                    });
                                    
                                    img.dataset.eventsAdded = 'true';
                                }
                                
                                // 부모 요소 처리
                                const parent = img.parentElement;
                                if (parent && !parent.dataset.imgParentProcessed) {
                                    let currentParent = parent;
                                    for (let i = 0; i < 3; i++) {
                                        if (currentParent) {
                                            currentParent.addEventListener('mouseenter', function() {
                                                const childImgs = this.querySelectorAll('img.blur-img');
                                                childImgs.forEach(childImg => {
                                                    childImg.style.setProperty('filter', 'none', 'important');
                                                });
                                            });
                                            
                                            currentParent.addEventListener('mouseleave', function() {
                                                const childImgs = this.querySelectorAll('img.blur-img');
                                                childImgs.forEach(childImg => {
                                                    childImg.style.setProperty('filter', 'blur(20px)', 'important');
                                                });
                                            });
                                            
                                            currentParent.addEventListener('click', function(e) {
                                                const childImgs = this.querySelectorAll('img.blur-img');
                                                if (childImgs.length > 0) {
                                                    e.preventDefault();
                                                    childImgs.forEach(childImg => {
                                                        childImg.classList.remove('blur-img');
                                                        childImg.classList.add('blur-img-safe');
                                                        childImg.style.setProperty('filter', childImg.dataset.originalFilter || 'none', 'important');
                                                    });
                                                }
                                            });
                                            
                                            currentParent = currentParent.parentElement;
                                        }
                                    }
                                    parent.dataset.imgParentProcessed = 'true';
                                }
                                
                                hasNewContent = true;
                            }
                        });
                        
                        // 새 텍스트 요소들 처리
                        const allNewElements = [node, ...node.querySelectorAll('*')];
                        
                        allNewElements.forEach(element => {
                            if (element.classList.contains('blur-text') || 
                                element.classList.contains('blur-text-safe')) {
                                return;
                            }
                            
                            const excludeTags = [
                                'SCRIPT', 'STYLE', 'HEAD', 'META', 'LINK', 'TITLE',
                                'INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'
                            ];
                            if (excludeTags.includes(element.tagName)) {
                                return;
                            }
                            
                            if (element.tagName.startsWith('YT-') || 
                                element.tagName.startsWith('YTD-') ||
                                element.tagName.startsWith('YTMUSIC-')) {
                                return;
                            }
                            
                            if (element.classList.contains('yt-content-metadata-view-model__metadata-text')) {
                                return;
                            }
                            
                            if (element.getAttribute('role') === 'button' ||
                                element.getAttribute('aria-label') ||
                                element.classList.contains('btn') ||
                                element.classList.contains('button') ||
                                element.hasAttribute('onclick') ||
                                element.style.cursor === 'pointer' ||
                                element.closest('button, [role="button"]')) {
                                return;
                            }
                            
                            const excludeClassPatterns = [
                                'yt-spec-',
                                'ytd-',
                                'icon',
                                'button',
                                'btn'
                            ];
                            
                            const hasExcludeClass = excludeClassPatterns.some(pattern => 
                                Array.from(element.classList).some(className => 
                                    className.toLowerCase().includes(pattern.toLowerCase())
                                )
                            );
                            
                            if (hasExcludeClass) {
                                return;
                            }
                            
                            if (element.getAttribute('role') === 'button' ||
                                element.getAttribute('role') === 'banner') {
                                return;
                            }
                            
                            if (element.querySelector('img')) {
                                return;
                            }
                            
                            const hasDirectText = Array.from(element.childNodes).some(node => 
                                node.nodeType === Node.TEXT_NODE && node.textContent.trim().length > 1
                            );
                            
                            if (hasDirectText && element.children.length <= 2) {
                                const text = element.textContent.trim();
                                
                                if (text.length > 1 && 
                                    !/^[\s\-\+\*\/\=\|\\\[\]\(\)\{\}\<\>\!\@\#\$\%\^\&\d]*$/.test(text)) {
                                    
                                    element.classList.add('blur-text');
                                    
                                    if (!element.dataset.blurEventAdded) {
                                        element.addEventListener('click', function(e) {
                                            e.preventDefault();
                                            e.stopPropagation();
                                            this.classList.remove('blur-text');
                                            this.classList.add('blur-text-safe');
                                        });
                                        element.dataset.blurEventAdded = 'true';
                                    }
                                    
                                    hasNewContent = true;
                                }
                            }
                        });
                    }
                }
            });
        });
        
        if (hasNewContent) {
            console.log('새 콘텐츠 블러 처리됨');
        }
    });
    
    observer.observe(document.body, {
        childList: true,
        subtree: true
    });
    
    return observer;
}
    
    // 전역 컨트롤 함수들
    window.removeAllBlur = function() {
        const blurredImages = document.querySelectorAll('.blur-img');
        const blurredTexts = document.querySelectorAll('.blur-text');
        
        blurredImages.forEach(img => {
            img.classList.remove('blur-img');
            img.classList.add('blur-img-safe');
            img.style.filter = '';
        });
        
        blurredTexts.forEach(text => {
            text.classList.remove('blur-text');
            text.classList.add('blur-text-safe');
        });
        
        console.log(`모든 블러 해제: 이미지 ${blurredImages.length}개, 텍스트 ${blurredTexts.length}개`);
    };
    
    window.applyAllBlur = function() {
        const safeImages = document.querySelectorAll('.blur-img-safe');
        const safeTexts = document.querySelectorAll('.blur-text-safe');
        
        safeImages.forEach(img => {
            img.classList.remove('blur-img-safe');
            img.classList.add('blur-img');
            img.style.filter = 'blur(20px)';
        });
        
        safeTexts.forEach(text => {
            text.classList.remove('blur-text-safe');
            text.classList.add('blur-text');
        });
        
        console.log(`모든 블러 재적용: 이미지 ${safeImages.length}개, 텍스트 ${safeTexts.length}개`);
    };
    
    window.forceBlurAll = function() {
        // 모든 이미지 강제 블러 (전역 함수)
        document.querySelectorAll('img').forEach(img => {
            img.classList.remove('blur-img-safe');
            img.classList.add('blur-img');
            img.style.setProperty('filter', 'blur(20px)', 'important');
            img.style.setProperty('cursor', 'pointer', 'important');
            img.dataset.blurProcessed = 'true';
        });
        
        // 모든 텍스트 강제 블러
        const selectors = ['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'span', 'div', 'a', 'li', 'td', 'th', 'label'];
        let textCount = 0;
        
        selectors.forEach(selector => {
            document.querySelectorAll(selector).forEach(element => {
                if (element.textContent.trim().length > 1 && !element.querySelector('img')) {
                    element.classList.remove('blur-text-safe');
                    element.classList.add('blur-text');
                    textCount++;
                }
            });
        });
        
        const imageCount = document.querySelectorAll('img').length;
        console.log(`강제 블러: 이미지 ${imageCount}개, 텍스트 ${textCount}개`);
    };
    
    window.getBlurStatus = function() {
        const status = {
            images: {
                total: document.querySelectorAll('img').length,
                blurred: document.querySelectorAll('.blur-img').length,
                safe: document.querySelectorAll('.blur-img-safe').length
            },
            texts: {
                total: document.querySelectorAll('p, h1, h2, h3, h4, h5, h6, span, div, a, li, td, th, label').length,
                blurred: document.querySelectorAll('.blur-text').length,
                safe: document.querySelectorAll('.blur-text-safe').length
            }
        };
        
        console.log('현재 블러 상태:', status);
        return status;
    };

    // 이미지 컨테이너 감지 및 처리 함수 추가
function handleImageContainers() {
    const imageContainers = document.querySelectorAll('span[class*="content_img"], div[class*="image"], .image-wrapper, .img-container');
    let count = 0;
    
    imageContainers.forEach(container => {
        const img = container.querySelector('img');
        if (img && !container.dataset.containerProcessed) {
            // 컨테이너에 호버 이벤트 등록
            container.addEventListener('mouseenter', function() {
                const childImg = this.querySelector('img');
                if (childImg && childImg.classList.contains('blur-img')) {
                    childImg.style.setProperty('filter', 'none', 'important');
                }
            });
            
            container.addEventListener('mouseleave', function() {
                const childImg = this.querySelector('img');
                if (childImg && childImg.classList.contains('blur-img')) {
                    childImg.style.setProperty('filter', 'blur(20px)', 'important');
                }
            });
            
            container.addEventListener('click', function(e) {
                e.preventDefault();
                const childImg = this.querySelector('img');
                if (childImg) {
                    childImg.classList.remove('blur-img');
                    childImg.classList.add('blur-img-safe');
                    childImg.style.setProperty('filter', childImg.dataset.originalFilter || 'none', 'important');
                }
            });
            
            container.dataset.containerProcessed = 'true';
            count++;
        }
    });
    
    return count;
}
    
    // 초기화
    function init() {
        console.log('강력한 블러 필터 시작');
        
        createStyles();
        
        const imageCount = blurAllImages();
        const textCount = blurAllTexts();
        
        observeNewContent();
        
        console.log(`초기화 완료: 이미지 ${imageCount}개, 텍스트 ${textCount}개 블러 처리`);
        console.log('사용법:');
        console.log('- 이미지 호버: 미리보기');
        console.log('- 텍스트 호버: 미리보기');  
        console.log('- 클릭: 블러 해제');
        console.log('- removeAllBlur(): 모든 블러 해제');
        console.log('- forceBlurAll(): 강제 블러');
        console.log('- getBlurStatus(): 상태 확인');
        
        return { imageCount, textCount };
    }
    
    return init();
})();