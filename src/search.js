/**
 * Search - 検索機能（Nominatim API + ローカルサジェスト）
 */
const Search = (() => {
    const NOMINATIM_API = 'https://nominatim.openstreetmap.org/search';
    let debounceTimer = null;

    // 47都道府県
    const PREFECTURES = [
        { name: '北海道', lat: 43.0646, lon: 141.3468 },
        { name: '青森県', lat: 40.8244, lon: 140.7400 },
        { name: '岩手県', lat: 39.7036, lon: 141.1527 },
        { name: '宮城県', lat: 38.2688, lon: 140.8721 },
        { name: '秋田県', lat: 39.7186, lon: 140.1024 },
        { name: '山形県', lat: 38.2404, lon: 140.3634 },
        { name: '福島県', lat: 37.7500, lon: 140.4678 },
        { name: '茨城県', lat: 36.3418, lon: 140.4468 },
        { name: '栃木県', lat: 36.5657, lon: 139.8836 },
        { name: '群馬県', lat: 36.3911, lon: 139.0608 },
        { name: '埼玉県', lat: 35.8569, lon: 139.6489 },
        { name: '千葉県', lat: 35.6047, lon: 140.1233 },
        { name: '東京都', lat: 35.6895, lon: 139.6917 },
        { name: '神奈川県', lat: 35.4478, lon: 139.6425 },
        { name: '新潟県', lat: 37.9026, lon: 139.0236 },
        { name: '富山県', lat: 36.6953, lon: 137.2114 },
        { name: '石川県', lat: 36.5946, lon: 136.6256 },
        { name: '福井県', lat: 36.0652, lon: 136.2219 },
        { name: '山梨県', lat: 35.6642, lon: 138.5684 },
        { name: '長野県', lat: 36.2325, lon: 138.1813 },
        { name: '岐阜県', lat: 35.3912, lon: 136.7222 },
        { name: '静岡県', lat: 34.9769, lon: 138.3831 },
        { name: '愛知県', lat: 35.1802, lon: 136.9066 },
        { name: '三重県', lat: 34.7303, lon: 136.5086 },
        { name: '滋賀県', lat: 35.0045, lon: 135.8686 },
        { name: '京都府', lat: 35.0116, lon: 135.7681 },
        { name: '大阪府', lat: 34.6863, lon: 135.5200 },
        { name: '兵庫県', lat: 34.6913, lon: 135.1830 },
        { name: '奈良県', lat: 34.6851, lon: 135.8049 },
        { name: '和歌山県', lat: 34.2261, lon: 135.1675 },
        { name: '鳥取県', lat: 35.5039, lon: 134.2383 },
        { name: '島根県', lat: 35.4723, lon: 133.0505 },
        { name: '岡山県', lat: 34.6618, lon: 133.9344 },
        { name: '広島県', lat: 34.3963, lon: 132.4596 },
        { name: '山口県', lat: 34.1861, lon: 131.4714 },
        { name: '徳島県', lat: 34.0658, lon: 134.5593 },
        { name: '香川県', lat: 34.3401, lon: 134.0434 },
        { name: '愛媛県', lat: 33.8416, lon: 132.7657 },
        { name: '高知県', lat: 33.5597, lon: 133.5311 },
        { name: '福岡県', lat: 33.6064, lon: 130.4183 },
        { name: '佐賀県', lat: 33.2494, lon: 130.2988 },
        { name: '長崎県', lat: 32.7448, lon: 129.8737 },
        { name: '熊本県', lat: 32.7898, lon: 130.7417 },
        { name: '大分県', lat: 33.2382, lon: 131.6126 },
        { name: '宮崎県', lat: 31.9111, lon: 131.4239 },
        { name: '鹿児島県', lat: 31.5602, lon: 130.5581 },
        { name: '沖縄県', lat: 26.2124, lon: 127.6809 },
    ];

    // 人気の公園プリセット
    const POPULAR_PARKS = [
        { name: '上野恩賜公園', lat: 35.7146, lon: 139.7714, sub: '東京都' },
        { name: '代々木公園', lat: 35.6715, lon: 139.6950, sub: '東京都' },
        { name: '新宿御苑', lat: 35.6852, lon: 139.7100, sub: '東京都' },
        { name: '大阪城公園', lat: 34.6873, lon: 135.5262, sub: '大阪府' },
        { name: '兼六園', lat: 36.5625, lon: 136.6628, sub: '石川県' },
        { name: '栗林公園', lat: 34.3301, lon: 134.0465, sub: '香川県' },
        { name: '後楽園', lat: 34.6673, lon: 133.9344, sub: '岡山県' },
        { name: '偕楽園', lat: 36.3761, lon: 140.4513, sub: '茨城県' },
        { name: '奈良公園', lat: 34.6851, lon: 135.8430, sub: '奈良県' },
        { name: '嵐山公園', lat: 35.0116, lon: 135.6778, sub: '京都府' },
        { name: '平和記念公園', lat: 34.3915, lon: 132.4536, sub: '広島県' },
        { name: '旭山動物園', lat: 43.7693, lon: 142.3845, sub: '北海道' },
    ];

    /**
     * 初期化 — 検索入力やボタンにイベントをバインド
     */
    function init() {
        const input = document.getElementById('search-input');
        const clearBtn = document.getElementById('search-clear-btn');
        const resultsEl = document.getElementById('search-results-wrapper');

        // 入力時サジェスト（デバウンス300ms）
        input.addEventListener('input', () => {
            const q = input.value.trim();
            toggleClearBtn(q.length > 0);

            if (debounceTimer) clearTimeout(debounceTimer);

            if (q.length === 0) {
                hideResults();
                return;
            }

            debounceTimer = setTimeout(() => showSuggestions(q), 300);
        });

        // Enterキーで検索実行
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                const q = input.value.trim();
                if (q) performSearch(q);
            }
        });

        // クリアボタン
        clearBtn.addEventListener('click', () => {
            input.value = '';
            toggleClearBtn(false);
            hideResults();
            input.focus();
        });

        // パネル外クリックでサジェスト閉じる
        document.addEventListener('click', (e) => {
            if (!e.target.closest('#search-panel')) {
                hideResults();
            }
        });
    }

    /**
     * クリアボタンの表示/非表示
     */
    function toggleClearBtn(show) {
        document.getElementById('search-clear-btn')
            .classList.toggle('visible', show);
    }

    /**
     * ローカルプリセットと表示中データからサジェストを表示
     */
    function showSuggestions(query) {
        const lower = query.toLowerCase();
        let results = [];

        // 1. 現在表示中の公園からマッチ（名前・住所）
        const currentParks = typeof MapManager !== 'undefined' && MapManager.getCurrentMarkers
            ? MapManager.getCurrentMarkers().map(m => m.park)
            : [];

        for (const park of currentParks) {
            if (park.name.toLowerCase().includes(lower) || (park.address && park.address.toLowerCase().includes(lower))) {
                results.push({
                    icon: '🌳',
                    name: park.name,
                    sub: park.address || '現在表示中',
                    lat: park.lat,
                    lon: park.lon,
                    zoom: 17, // より近くズーム
                    isLocalPark: true,
                    parkData: park
                });
            }
        }

        // 2. 都道府県マッチ
        for (const pref of PREFECTURES) {
            if (pref.name.includes(query)) {
                results.push({
                    icon: '📍',
                    name: pref.name,
                    sub: '都道府県',
                    lat: pref.lat,
                    lon: pref.lon,
                    zoom: 11,
                });
            }
        }

        // 3. 人気の公園マッチ
        for (const park of POPULAR_PARKS) {
            // 既に表示中データで登録されていれば重複を避ける
            if (!results.find(r => r.name === park.name)) {
                if (park.name.toLowerCase().includes(lower) || park.sub.includes(query)) {
                    results.push({
                        icon: '🌟',
                        name: park.name,
                        sub: park.sub,
                        lat: park.lat,
                        lon: park.lon,
                        zoom: 15,
                    });
                }
            }
        }

        renderResults(results.slice(0, 8));
    }

    /**
     * 検索結果をDOMに描画
     */
    function renderResults(items) {
        const ul = document.getElementById('search-results');
        const wrapper = document.getElementById('search-results-wrapper');
        const emptyEl = document.getElementById('search-empty');

        ul.innerHTML = '';

        if (items.length === 0) {
            wrapper.classList.add('visible');
            emptyEl.classList.add('visible');
            return;
        }

        emptyEl.classList.remove('visible');
        wrapper.classList.add('visible');

        for (const item of items) {
            const li = document.createElement('li');
            li.className = 'search-result-item';
            li.innerHTML = `
        <span class="result-icon">${item.icon}</span>
        <span class="result-name">${item.name}</span>
        <span class="result-sub">${item.sub}</span>
      `;
            li.addEventListener('click', () => {
                goToLocation(item.lat, item.lon, item.zoom, item.name);
                hideResults();
                document.getElementById('search-input').value = item.name;
                toggleClearBtn(true);

                // 表示中の公園なら詳細を開く
                if (item.isLocalPark && typeof UI !== 'undefined') {
                    setTimeout(() => UI.showDetail(item.parkData), 1000);
                }
            });
            ul.appendChild(li);
        }
    }

    /**
     * 検索結果を非表示にする
     */
    function hideResults() {
        document.getElementById('search-results-wrapper').classList.remove('visible');
        document.getElementById('search-empty').classList.remove('visible');
    }

    /**
     * Nominatim API等で自由テキスト検索
     */
    async function performSearch(query) {
        const lower = query.toLowerCase();

        // 1. 現在表示中の公園から完全一致または部分一致を探す（優先）
        const currentParks = typeof MapManager !== 'undefined' && MapManager.getCurrentMarkers
            ? MapManager.getCurrentMarkers().map(m => m.park)
            : [];

        const localMatchPark = currentParks.find(park =>
            park.name.toLowerCase() === lower ||
            park.name.toLowerCase().includes(lower) ||
            (park.address && park.address.toLowerCase().includes(lower))
        );

        if (localMatchPark) {
            goToLocation(localMatchPark.lat, localMatchPark.lon, 17, localMatchPark.name);
            hideResults();
            if (typeof UI !== 'undefined') {
                setTimeout(() => UI.showDetail(localMatchPark), 1000);
            }
            return;
        }

        // 2. ローカルプリセットを確認
        const localMatch = [...PREFECTURES, ...POPULAR_PARKS]
            .find(item => item.name === query || item.name.toLowerCase().includes(lower));

        if (localMatch) {
            goToLocation(localMatch.lat, localMatch.lon, localMatch.sub ? 15 : 11, localMatch.name);
            hideResults();
            return;
        }

        // Nominatim API で検索
        UI.showLoading(true);
        try {
            const params = new URLSearchParams({
                q: query,
                format: 'json',
                countrycodes: 'jp',
                limit: '5',
                'accept-language': 'ja',
            });

            const res = await fetch(`${NOMINATIM_API}?${params}`, {
                headers: { 'User-Agent': 'ParkExplorerJapan/1.0' },
            });

            if (!res.ok) throw new Error(`HTTP ${res.status}`);

            const data = await res.json();

            if (data.length > 0) {
                const top = data[0];
                const lat = parseFloat(top.lat);
                const lon = parseFloat(top.lon);
                goToLocation(lat, lon, 14, top.display_name.split(',')[0]);

                // 検索結果をサジェストとして表示
                const items = data.map(d => ({
                    icon: '📍',
                    name: d.display_name.split(',')[0],
                    sub: d.display_name.split(',').slice(1, 3).join(', ').trim(),
                    lat: parseFloat(d.lat),
                    lon: parseFloat(d.lon),
                    zoom: 14,
                }));
                renderResults(items);
            } else {
                UI.showToast(`"${query}" の検索結果が見つかりませんでした`, 'info');
            }
        } catch (err) {
            console.error('検索エラー:', err);
            UI.showToast('検索に失敗しました', 'error');
        } finally {
            UI.showLoading(false);
        }
    }

    /**
     * 指定位置に地図を移動して公園を読み込む
     */
    function goToLocation(lat, lon, zoom, name) {
        MapManager.flyTo(lat, lon, zoom);
        if (name) {
            UI.showToast(`${name} に移動しました`, 'success');
        }
    }

    return { init, performSearch, goToLocation, hideResults };
})();
