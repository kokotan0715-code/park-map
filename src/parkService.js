/**
 * ParkService - Overpass API を使って日本全国の公園データを取得する
 * カテゴリ: park(公園), garden(庭園), nature(自然公園), national(国立公園)
 */
const ParkService = (() => {
  // 複数のOverpassエンドポイント（フォールバック用）
  const OVERPASS_ENDPOINTS = [
    'https://overpass.kumi.systems/api/interpreter',
    'https://overpass-api.de/api/interpreter',
    'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  ];
  let currentEndpointIndex = 0;

  // カテゴリマッピング（新HTMLのdata-filter属性に対応）
  const CATEGORY_MAP = {
    park:     { label: '公園',     icon: '🌳', color: 'var(--cat-park)' },
    garden:   { label: '庭園',     icon: '🌸', color: 'var(--cat-garden)' },
    nature_reserve:  { label: '自然公園', icon: '🏔️', color: 'var(--cat-nature)' },
    national_park:{ label: '国立公園', icon: '🏞️', color: 'var(--cat-national)' },
  };

  /**
   * Overpassクエリで使うフィルター条件を組み立てる
   */
  function buildQuery(bbox, category) {
    const parts = [];

    // カテゴリ別のタグフィルター
    const tagSets = {
      park:     [['leisure', 'park']],
      garden:   [['leisure', 'garden']],
      nature_reserve:  [['leisure', 'nature_reserve']],
      national_park:[['boundary', 'national_park']],
    };

    const categories = category === 'all'
      ? Object.keys(tagSets)
      : [category];

    for (const cat of categories) {
      const tags = tagSets[cat];
      if (!tags) continue;
      for (const [key, val] of tags) {
        parts.push(`node["${key}"="${val}"](${bbox});`);
        parts.push(`way["${key}"="${val}"](${bbox});`);
        parts.push(`relation["${key}"="${val}"](${bbox});`);
      }
    }

    return `
      [out:json][timeout:30];
      (
        ${parts.join('\n        ')}
      );
      out center 300;
    `;
  }

  /**
   * 指定したバウンディングボックス内の公園を取得
   * @param {L.LatLngBounds} bounds - 地図の表示範囲
   * @param {string} category - フィルターカテゴリ（all|park|garden|nature|national）
   * @param {function} onProgress - 進捗コールバック(0-100)
   * @returns {Promise<Array>} 公園オブジェクトの配列
   */
  async function fetchParks(bounds, category = 'all', onProgress) {
    const bbox = [
      bounds.getSouth(), bounds.getWest(),
      bounds.getNorth(), bounds.getEast(),
    ].join(',');

    const query = buildQuery(bbox, category);
    if (onProgress) onProgress(10);

    let lastError = null;

    for (let attempt = 0; attempt < OVERPASS_ENDPOINTS.length; attempt++) {
      const idx = (currentEndpointIndex + attempt) % OVERPASS_ENDPOINTS.length;
      const endpoint = OVERPASS_ENDPOINTS[idx];

      try {
        if (onProgress) onProgress(20 + attempt * 15);

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 20000);

        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: `data=${encodeURIComponent(query)}`,
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        if (onProgress) onProgress(70);
        const data = await response.json();
        currentEndpointIndex = idx;

        if (onProgress) onProgress(85);
        const parks = parseElements(data.elements || []);

        if (onProgress) onProgress(100);
        console.log(`✅ Overpass取得成功 [${endpoint}] → ${parks.length}件`);
        return parks;

      } catch (err) {
        console.warn(`⚠️ ${endpoint} 失敗:`, err.message);
        lastError = err;
      }
    }

    throw lastError || new Error('全エンドポイントに接続できませんでした');
  }

  /**
   * Overpass APIのレスポンスをパースして公園オブジェクト配列にする
   */
  function parseElements(elements) {
    const parks = [];
    const seen = new Set();

    for (const el of elements) {
      // 座標の取得
      let lat, lon;
      if (el.type === 'node') {
        lat = el.lat;
        lon = el.lon;
      } else if (el.center) {
        lat = el.center.lat;
        lon = el.center.lon;
      } else {
        continue;
      }

      // 重複除外（座標の近いもの）
      const key = `${lat.toFixed(4)},${lon.toFixed(4)}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const tags = el.tags || {};
      
      // 名称の推測ロジックを強化（なるべく「名称不明」を避ける）
      let name = tags.name || tags['name:ja'] || tags['official_name'] || tags['alt_name'] || tags['loc_name'] || tags['name:en'] || tags['short_name'];
      
      if (!name) {
          // 名前タグがない場合は、住所情報から推測する
          const addr = tags['addr:full'] || tags['addr:city'] || tags['addr:suburb'] || tags['addr:neighbourhood'];
          if (addr) {
              name = `${addr}付近の公園`;
          } else if (tags.operator) {
              name = `${tags.operator}管轄の公園`;
          } else {
              name = '名称不明の公園';
          }
      }

      // カテゴリ判別（新HTMLのdata-filter値に対応）
      let category = 'park';
      if (tags.boundary === 'national_park')      category = 'national_park';
      else if (tags.leisure === 'garden')          category = 'garden';
      else if (tags.leisure === 'nature_reserve')  category = 'nature_reserve';

      parks.push({
        id: el.id,
        name,
        lat,
        lon,
        category,
        address: tags['addr:full'] || tags['addr:city'] || '',
        operator: tags.operator || '',
        website: tags.website || tags['contact:website'] || '',
        phone: tags.phone || tags['contact:phone'] || '',
        openingHours: tags.opening_hours || '',
        wikidata: tags.wikidata || '',
        wikipedia: tags.wikipedia || '',
        access: tags.access || '',
        fee: tags.fee || '',
      });
    }

    return parks;
  }

  /**
   * カテゴリ情報を取得
   */
  function getCategoryInfo(cat) {
    return CATEGORY_MAP[cat] || CATEGORY_MAP.park;
  }

  return { fetchParks, getCategoryInfo, CATEGORY_MAP };
})();
