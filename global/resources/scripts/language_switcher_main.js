(function () {
    let isLanguageSwitcherBound = false;
    let translationDataCache = null;

    const SUPPORTED_LANGS = ['en', 'ko', 'ja'];
    const STATS_JSON_PATH = '/global/resources/data/translations_main.json';

    window.initializeLanguageSwitcher = async function () {
        const langSelect = document.getElementById('lang-select');

        if (!langSelect) {
            console.error("Error: Could not find element with id 'lang-select'. Language switching will not work.");
            return;
        }

        const urlParams = new URLSearchParams(window.location.search);
        const currentLang = getCurrentLang(urlParams);
        const currentDocId = normalizeDocId(urlParams.get('doc') || 'default');

        // 현재 드롭다운 값 설정
        langSelect.value = currentLang;

        // 언어별 문서 수 기준 백분율을 옵션 라벨에 반영
        await updateLanguageOptionLabels(langSelect);

        // 중복 바인딩 방지
        if (isLanguageSwitcherBound) {
            return;
        }
        isLanguageSwitcherBound = true;

        langSelect.addEventListener('change', (e) => {
            const newLang = e.target.value;
            const currentUrl = new URL(window.location.href);

            // doc는 참조/유지 목적으로만 쿼리에 남김
            currentUrl.searchParams.set('doc', currentDocId);
            currentUrl.searchParams.set('lang', newLang);

            // 경로도 언어에 맞게 정리
            currentUrl.pathname = buildLocalizedMainPath(newLang);

            window.location.href = currentUrl.toString();
        });
    };

    async function loadTranslationCounts() {
        if (translationDataCache) {
            return translationDataCache;
        }

        try {
            const response = await fetch(STATS_JSON_PATH, { cache: 'no-store' });
            if (!response.ok) {
                return null;																  
            }
            translationDataCache = await response.json();
            return translationDataCache;
        } catch (error) {
            console.warn('Unable to load JSON translation counts.', error);
            return null;
        }
    }

    function extractDocCount(statsData, lang) {
        if (!statsData || typeof statsData !== 'object') {

            return null;						
        }

        const raw =
            statsData?.languages?.[lang]?.count ??
            statsData?.languages?.[lang] ??
            statsData?.[lang]?.count ??
            statsData?.[lang];

        if (raw === undefined || raw === null || raw === '') {
            return null;
        }

        const num = Number(raw);
        if (!Number.isFinite(num) || num < 0) {
            return null;
        }

        return Math.floor(num);
    }

    async function updateLanguageOptionLabels(langSelect) {
        const statsData = await loadTranslationCounts();

        const countsByLang = {};
        const validCounts = [];

        for (const lang of SUPPORTED_LANGS) {
            const count = extractDocCount(statsData, lang);
            countsByLang[lang] = count;
            if (count !== null) {
                validCounts.push(count);		
            }		
        }

        const maxCount = validCounts.length > 0 ? Math.max(...validCounts) : 0;

        for (const lang of SUPPORTED_LANGS) {
            const option = langSelect.querySelector(`option[value="${lang}"]`);
            if (!option) continue;

            if (!option.dataset.baseLabel) {
                option.dataset.baseLabel = stripExistingRateLabel(option.textContent);
            }

            const baseLabel = option.dataset.baseLabel;
            const count = countsByLang[lang];

            if (count === null || maxCount <= 0) {
                option.textContent = `${baseLabel} (--%)`;
                continue;
            }

            const rate = Math.max(0, Math.min(100, Math.round((count / maxCount) * 100)));
            option.textContent = `${baseLabel} (${rate}%)`;
        }									   
    }

    function stripExistingRateLabel(text) {
        return text.replace(/\s*\((?:\d+|--)%\)\s*$/, '').trim();
    }

    function getCurrentLang(urlParams) {
        const langFromQuery = urlParams.get('lang');
        if (SUPPORTED_LANGS.includes(langFromQuery)) {
            return langFromQuery;
        }

        const pathSegments = window.location.pathname.split('/').filter(Boolean);
        const wikiIndex = pathSegments.indexOf('wiki');

        if (wikiIndex !== -1 && pathSegments.length > wikiIndex + 1) {
            const nextSegment = pathSegments[wikiIndex + 1];
            if (SUPPORTED_LANGS.includes(nextSegment)) {
                return nextSegment;
            }
        }

        return 'en';
    }

    function normalizeDocId(rawDocId) {
        return (rawDocId || 'default').replace(/_(en|ko|ja)$/i, '');
    }

    function buildLocalizedMainPath(lang) {
        return `/global/wiki/${lang}/index_main.html`;
    }

    // 초기 doc/lang 보정
    const currentUrl = new URL(window.location.href);
    const params = currentUrl.searchParams;

    const normalizedDoc = normalizeDocId(params.get('doc') || 'default');
    const normalizedLang = getCurrentLang(params);

    let shouldReplace = false;

    if (params.get('doc') !== normalizedDoc) {
        params.set('doc', normalizedDoc);
        shouldReplace = true;
    }

    if (!params.has('lang')) {
        params.set('lang', normalizedLang);
        shouldReplace = true;
    }

    if (shouldReplace) {
        window.history.replaceState({}, '', currentUrl.toString());
    }

    // navbox가 나중에 로드되는 구조 대응
    window.addEventListener('wikinavbox-loaded', () => {
        window.initializeLanguageSwitcher();
    });

    // 문서가 다시 로드되는 구조가 있다면 옵션 라벨 재계산
    window.addEventListener('wikiContentLoaded', () => {
        window.initializeLanguageSwitcher();
    });
})();
