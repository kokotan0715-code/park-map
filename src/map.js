/**
 * MapManager - Leaflet地図とマーカーの管理
 * 遅延読み込み対応: ズーム12以上でデータ取得、キャッシュ連動
 */
const MapManager = (() => {
    let map = null;
    let clusterGroup = null;
    let currentMarkers = [];
    let fetchTimeout = null;
    let currentCategory = 'all';
    let isLoading = false;

    // 日本の初期表示
    const JAPAN_CENTER = [38.0, 137.0];
    const INITIAL_ZOOM = 5;
    const MIN_FETCH_ZOOM = 12; // ズーム12以上でデータ取得（10→12に引き上げ）

    /**
     * 地図を初期化してDOM#mapに描画
     */
    function init() {
        map = L.map('map', {
            center: JAPAN_CENTER,
            zoom: INITIAL_ZOOM,
            zoomControl: true,
            maxBounds: [[20, 120], [50, 156]],
            minZoom: 5,
            maxZoom: 18,
        });

        // タイルレイヤー（標準OSM + CSSフィルターでダーク化）
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors | Overpass API',
            maxZoom: 19,
        }).addTo(map);

        // マーカークラスター
        clusterGroup = L.markerClusterGroup({
            maxClusterRadius: 50,
            spiderfyOnMaxZoom: true,
            showCoverageOnHover: false,
            zoomToBoundsOnClick: true,
            disableClusteringAtZoom: 16,
            chunkedLoading: true,
        });
        map.addLayer(clusterGroup);

        // ズームコントロール位置
        map.zoomControl.setPosition('bottomright');

        // 地図移動完了時にデータ取得（デバウンス付き）
        map.on('moveend', () => {
            if (fetchTimeout) clearTimeout(fetchTimeout);
            fetchTimeout = setTimeout(() => {
                if (map.getZoom() >= MIN_FETCH_ZOOM) {
                    loadParks();
                } else {
                    // ズーム不足時はマーカーをクリアしてガイダンス表示
                    clusterGroup.clearLayers();
                    currentMarkers = [];
                    UI.updateParkCount(0);
                }
            }, 400); // 600ms→400ms（キャッシュにより応答性向上）
        });

        // 初期状態: ズームが足りない場合のガイダンス
        if (map.getZoom() < MIN_FETCH_ZOOM) {
            UI.showLoading(false);
            UI.showToast('地図をズームインして公園を探索しましょう！ 🌳（ズーム12以上で表示）', 'info');
        } else {
            loadParks();
        }
    }

    /**
     * 公園データを取得してマーカーを配置（キャッシュ対応）
     */
    async function loadParks(category) {
        if (isLoading) return;

        // カテゴリ変更時はキャッシュをクリア
        if (category !== undefined && category !== currentCategory) {
            currentCategory = category;
            ParkService.clearCache();
        }

        if (map.getZoom() < MIN_FETCH_ZOOM) {
            UI.showToast(`ズームインすると公園が表示されます 🔍（現在: ${map.getZoom()} / 必要: ${MIN_FETCH_ZOOM}以上）`, 'info');
            return;
        }

        isLoading = true;
        const zoom = map.getZoom();
        const bounds = map.getBounds();

        // まずキャッシュチェック（キャッシュヒット時はローディング表示不要）
        try {
            const result = await ParkService.fetchParksIfNeeded(bounds, currentCategory, zoom, (pct) => {
                // キャッシュミス時のみローディング表示を発動
                if (pct <= 10) {
                    UI.showLoading(true);
                }
                UI.setProgress(pct);
            });

            displayParks(result.parks);
            UI.updateParkCount(result.parks.length);

            if (result.fromCache) {
                // キャッシュヒット時は軽い通知
                console.log(`📦 キャッシュからロード: ${result.parks.length}件`);
            }

            if (result.parks.length === 0) {
                UI.showToast('この範囲に公園が見つかりませんでした', 'info');
            }
        } catch (err) {
            console.error('公園データ取得エラー:', err);
            UI.showToast('データの取得に失敗しました。しばらく待ってから再度お試しください。', 'error');
        } finally {
            isLoading = false;
            UI.showLoading(false);
        }
    }

    /**
     * 公園マーカーを地図上に描画
     */
    function displayParks(parks) {
        clusterGroup.clearLayers();
        currentMarkers = [];

        for (const park of parks) {
            const catInfo = ParkService.getCategoryInfo(park.category);

            // カスタムDivIconマーカー
            const icon = L.divIcon({
                className: 'custom-marker',
                html: `<div class="park-marker cat-${park.category}"><span>${catInfo.icon}</span></div>`,
                iconSize: [34, 34],
                iconAnchor: [17, 34],
                popupAnchor: [0, -36],
            });

            const marker = L.marker([park.lat, park.lon], { icon });

            // ポップアップ
            marker.bindPopup(createPopupHTML(park), {
                maxWidth: 320,
                minWidth: 230,
            });

            // ツールチップ（ホバー時に名前表示）
            marker.bindTooltip(park.name, {
                direction: 'top',
                offset: [0, -38],
            });

            // クリックで詳細パネルも表示
            marker.on('click', () => {
                UI.showDetail(park);
            });

            clusterGroup.addLayer(marker);
            currentMarkers.push({ marker, park });
        }
    }

    /**
     * ポップアップHTMLを生成
     */
    function createPopupHTML(park) {
        const catInfo = ParkService.getCategoryInfo(park.category);

        let metaLines = '';
        if (park.openingHours) metaLines += `<div class="popup-meta-item">🕐 ${park.openingHours}</div>`;
        if (park.operator) metaLines += `<div class="popup-meta-item">🏢 ${park.operator}</div>`;
        if (park.fee) metaLines += `<div class="popup-meta-item">💰 ${park.fee === 'no' ? '無料' : park.fee}</div>`;

        let actions = `
      <a href="https://www.google.com/maps/dir/?api=1&destination=${park.lat},${park.lon}" target="_blank" rel="noopener">
        🧭 ルート
      </a>`;

        if (park.website) {
            actions += `<a href="${park.website}" target="_blank" rel="noopener">🌐 公式</a>`;
        }

        if (park.wikipedia) {
            const [lang, ...titleParts] = park.wikipedia.split(':');
            const title = titleParts.join(':');
            actions += `<a href="https://${lang || 'ja'}.wikipedia.org/wiki/${encodeURIComponent(title)}" target="_blank" rel="noopener">📖 Wiki</a>`;
        }

        return `
      <div class="park-popup">
        <div class="popup-category cat-${park.category}">${catInfo.icon} ${catInfo.label}</div>
        <div class="popup-name">${park.name}</div>
        ${park.address ? `<div class="popup-address">📍 ${park.address}</div>` : ''}
        ${metaLines ? `<div class="popup-meta">${metaLines}</div>` : ''}
        <div class="popup-actions">${actions}</div>
      </div>`;
    }

    /**
     * 指定座標にアニメーション付きで移動
     */
    function flyTo(lat, lon, zoom = 14) {
        map.flyTo([lat, lon], zoom, {
            duration: 1.5,
            easeLinearity: 0.5,
        });
    }

    /**
     * 地図オブジェクトを取得
     */
    function getMap() {
        return map;
    }

    /**
     * 現在のフィルターカテゴリを取得
     */
    function getCurrentCategory() {
        return currentCategory;
    }

    /**
     * 現在マップ上に表示されているマーカーと公園データを取得
     */
    function getCurrentMarkers() {
        return currentMarkers;
    }

    /**
     * 最小取得ズームレベルを取得
     */
    function getMinFetchZoom() {
        return MIN_FETCH_ZOOM;
    }

    return { init, loadParks, displayParks, flyTo, getMap, getCurrentCategory, getCurrentMarkers, getMinFetchZoom };
})();
