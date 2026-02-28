const fs = require('fs');
const vm = require('vm');

const context = vm.createContext({
    console: console,
    window: {},
    document: {},
    navigator: {},
    L: { map: () => {}, markerClusterGroup: () => {}, divIcon: () => {}, tileLayer: () => ({ addTo: () => {} }) },
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
    fetch: () => Promise.resolve({ ok: true, json: () => Promise.resolve({}) })
});

const files = [
    'src/parkService.js',
    'src/map.js',
    'src/search.js',
    'src/ui.js'
];

try {
    for (const file of files) {
        const code = fs.readFileSync(file, 'utf8');
        vm.runInContext(code, context, { filename: file });
        console.log(`Loaded ${file}`);
    }
    console.log('MapManager loaded:', typeof context.MapManager !== 'undefined');
} catch (e) {
    console.error('Error loading files:', e);
}
