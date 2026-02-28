/**
 * Main - アプリケーション初期化（エントリーポイント）
 */
(function () {
    'use strict';

    document.addEventListener('DOMContentLoaded', () => {
        console.log('🌿 Park Explorer Japan 起動中...');

        try {
            // 各モジュールを順に初期化
            MapManager.init();
            Search.init();
            UI.init();

            console.log('✅ 全モジュールの初期化が完了しました');

            // ウェルカムメッセージ（少し遅延して表示）
            setTimeout(() => {
                UI.showToast('地図をスクロール・ズームして公園を探索しましょう！ 🌳', 'info');
            }, 1500);

        } catch (err) {
            console.error('❌ 初期化エラー:', err);

            // ローディングを非表示にしてエラー通知
            const overlay = document.getElementById('loading-overlay');
            if (overlay) overlay.classList.add('hidden');

            // 画面にエラーを表示
            document.body.insertAdjacentHTML('beforeend', `
        <div style="
          position:fixed; inset:0; z-index:9999;
          display:flex; align-items:center; justify-content:center;
          background:rgba(6,10,19,0.95);
          color:#ef4444; font-family:'Inter','Noto Sans JP',sans-serif;
          text-align:center; padding:2rem;
        ">
          <div>
            <p style="font-size:2rem; margin-bottom:1rem;">⚠️</p>
            <p style="font-size:1.1rem; font-weight:600;">アプリケーションの起動に失敗しました</p>
            <p style="font-size:0.85rem; color:#94a3b8; margin-top:0.5rem;">
              ${err.message}
            </p>
            <button onclick="location.reload()" style="
              margin-top:1.5rem; padding:10px 28px;
              background:linear-gradient(135deg,#22d3a7,#0ea5e9);
              border:none; border-radius:10px; color:#0b1120;
              font-weight:600; font-size:0.9rem; cursor:pointer;
            ">再読み込み</button>
          </div>
        </div>
      `);
        }
    });
})();
