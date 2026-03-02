/**
 * UI - UIイベント管理・トースト・詳細パネル・ローディング制御
 */
const UI = (() => {
    /**
     * 初期化 — フィルターチップ、現在地ボタン、詳細パネルのイベントバインド
     */
    function init() {
        // フィルターチップ切替
        const chips = document.querySelectorAll('#filter-chips .chip');
        chips.forEach(chip => {
            chip.addEventListener('click', () => {
                chips.forEach(c => c.classList.remove('active'));
                chip.classList.add('active');
                const category = chip.dataset.filter;
                MapManager.loadParks(category);
            });
        });

        // 現在地ボタン
        document.getElementById('locate-btn').addEventListener('click', locateUser);

        // 詳細パネル閉じるボタン
        document.getElementById('detail-close').addEventListener('click', hideDetail);
    }

    /* ========== ローディング ========== */

    /**
     * ローディングオーバーレイの表示/非表示
     */
    function showLoading(visible) {
        const overlay = document.getElementById('loading-overlay');
        if (visible) {
            overlay.classList.remove('hidden');
            setProgress(0);
        } else {
            // 100%にしてからフェードアウト
            setProgress(100);
            setTimeout(() => {
                overlay.classList.add('hidden');
            }, 350);
        }
    }

    /**
     * プログレスバーの進捗を設定 (0-100)
     */
    function setProgress(percent) {
        const fill = document.getElementById('progress-fill');
        if (fill) {
            fill.style.width = `${Math.min(100, Math.max(0, percent))}%`;
        }
    }

    /**
     * ローディングテキストを更新
     */
    function setLoadingText(text) {
        const el = document.getElementById('loader-text');
        if (el) el.textContent = text;
    }

    /**
     * ズームレベルに応じた取得状況テキストを表示
     */
    function showZoomHint(currentZoom, minZoom) {
        const diff = minZoom - currentZoom;
        if (diff > 0) {
            showToast(`あと ${diff} 段階ズームインすると公園データが表示されます 🔍`, 'info');
        }
    }

    /* ========== 公園件数バッジ ========== */

    /**
     * カウントアップアニメーション付きで件数を更新
     */
    function updateParkCount(count) {
        const el = document.getElementById('park-count');
        const current = parseInt(el.textContent.replace(/,/g, '')) || 0;
        if (current === count) return;

        const duration = 600;
        const start = performance.now();

        function tick(now) {
            const t = Math.min((now - start) / duration, 1);
            // easeOutQuad
            const eased = 1 - (1 - t) * (1 - t);
            const val = Math.round(current + (count - current) * eased);
            el.textContent = val.toLocaleString();
            if (t < 1) requestAnimationFrame(tick);
        }

        requestAnimationFrame(tick);
    }

    /* ========== 現在地 ========== */

    function locateUser() {
        if (!navigator.geolocation) {
            showToast('お使いのブラウザは位置情報に対応していません', 'error');
            return;
        }

        showLoading(true);
        setLoadingText('現在地を取得中...');

        navigator.geolocation.getCurrentPosition(
            (pos) => {
                showLoading(false);
                MapManager.flyTo(pos.coords.latitude, pos.coords.longitude, 14);
                showToast('現在地に移動しました 📍', 'success');
            },
            (err) => {
                showLoading(false);
                const msgs = {
                    1: '位置情報の使用が許可されていません',
                    2: '位置情報を取得できませんでした',
                    3: '位置情報の取得がタイムアウトしました',
                };
                showToast(msgs[err.code] || '位置情報エラー', 'error');
            },
            { enableHighAccuracy: true, timeout: 10000 }
        );
    }

    /* ========== 詳細パネル ========== */

    /**
     * 公園の詳細パネルを表示
     */
    function showDetail(park) {
        const panel = document.getElementById('detail-panel');
        const catInfo = ParkService.getCategoryInfo(park.category);

        // カテゴリバッジ
        const categoryEl = document.getElementById('detail-category');
        categoryEl.textContent = `${catInfo.icon} ${catInfo.label}`;
        categoryEl.style.background = `color-mix(in srgb, ${catInfo.color} 15%, transparent)`;
        categoryEl.style.color = catInfo.color;

        // 名前
        document.getElementById('detail-name').textContent = park.name;

        // 住所
        setDetailRow('detail-address-row', 'detail-address', park.address);

        // 面積（Overpassデータには通常ないので非表示）
        setDetailRow('detail-area-row', 'detail-area', '');

        // 営業時間
        setDetailRow('detail-hours-row', 'detail-hours', park.openingHours);

        // Webサイト
        const websiteRow = document.getElementById('detail-website-row');
        const websiteLink = document.getElementById('detail-website');
        if (park.website) {
            websiteRow.classList.remove('hidden-row');
            websiteLink.href = park.website;
            websiteLink.textContent = new URL(park.website).hostname;
        } else {
            websiteRow.classList.add('hidden-row');
        }

        // 説明文（運営者情報など）
        const descEl = document.getElementById('detail-description');
        const descParts = [];
        if (park.operator) descParts.push(`運営: ${park.operator}`);
        if (park.fee) descParts.push(`料金: ${park.fee === 'no' ? '無料' : park.fee}`);
        if (park.access) descParts.push(`アクセス: ${park.access === 'yes' ? '自由' : park.access}`);
        descEl.textContent = descParts.join(' / ');

        // ルート案内ボタン
        document.getElementById('detail-directions-btn').onclick = () => {
            window.open(
                `https://www.google.com/maps/dir/?api=1&destination=${park.lat},${park.lon}`,
                '_blank'
            );
        };

        // Googleマップで見るボタン
        document.getElementById('detail-googlemaps-btn').onclick = () => {
            // "名称不明" などのプレースホルダーが含まれる場合は座標で検索、それ以外は名前+座標で正確に検索
            const isUnknown = park.name.includes('名称不明') || park.name.includes('付近の') || park.name.includes('管轄の');
            const query = isUnknown ? `${park.lat},${park.lon}` : `${park.name} ${park.lat},${park.lon}`;
            window.open(
                `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`,
                '_blank'
            );
        };

        // 共有ボタン
        document.getElementById('detail-share-btn').onclick = () => {
            const url = `https://www.google.com/maps/@${park.lat},${park.lon},15z`;
            if (navigator.share) {
                navigator.share({ title: park.name, url });
            } else {
                navigator.clipboard.writeText(url).then(() => {
                    showToast('リンクをコピーしました', 'success');
                });
            }
        };

        // パネルを表示
        panel.classList.add('open');
        panel.setAttribute('aria-hidden', 'false');
    }

    /**
     * 詳細パネルを閉じる
     */
    function hideDetail() {
        const panel = document.getElementById('detail-panel');
        panel.classList.remove('open');
        panel.setAttribute('aria-hidden', 'true');
    }

    /**
     * 詳細パネルの情報行を設定（空なら非表示）
     */
    function setDetailRow(rowId, textId, value) {
        const row = document.getElementById(rowId);
        const textEl = document.getElementById(textId);
        if (value) {
            row.classList.remove('hidden-row');
            textEl.textContent = value;
        } else {
            row.classList.add('hidden-row');
        }
    }

    /* ========== トースト通知 ========== */

    /**
     * トースト通知を表示
     * @param {string} message - メッセージ
     * @param {'info'|'success'|'error'|'warning'} type - 種類
     */
    function showToast(message, type = 'info') {
        const container = document.getElementById('toast-container');
        if (!container) return;

        const icons = { info: 'ℹ️', success: '✅', warning: '⚠️', error: '❌' };

        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        toast.innerHTML = `<span>${icons[type] || ''}</span> ${message}`;

        container.appendChild(toast);

        // 3秒後に消す
        setTimeout(() => {
            toast.classList.add('toast-exit');
            toast.addEventListener('animationend', () => toast.remove());
        }, 3000);
    }

    return {
        init,
        showLoading,
        setProgress,
        setLoadingText,
        showZoomHint,
        updateParkCount,
        showDetail,
        hideDetail,
        showToast,
    };
})();
