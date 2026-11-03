(function (root) {
    'use strict';

    const SVG = 'http://www.w3.org/2000/svg';
    const environments = {
        normal: 'road', eco: 'eco', sport: 'sport', 'tow-haul': 'tow',
        slippery: 'rain', weather: 'rain', trail: 'trail',
        'deep-snow-sand': 'snow', 'mud-sand': 'sand', baja: 'baja', 'rock-crawl': 'rock'
    };
    let sequence = 0;

    function shape(tag, attributes, parent) {
        const node = document.createElementNS(SVG, tag);
        Object.entries(attributes || {}).forEach(function ([key, value]) {
            node.setAttribute(key, String(value));
        });
        if (parent) parent.appendChild(node);
        return node;
    }

    // Original fixed isometric artwork. These coordinates are never sensor values.
    function project(x, y, z) {
        return [330 + x * 0.93 - y * 0.8, 171 + (x + y) * 0.32 - z * 0.85];
    }

    function polygon(parent, points, className, fill) {
        const attributes = { points: points.map(function (point) {
            return project(...point).join(',');
        }).join(' '), class: className };
        if (fill) attributes.fill = fill;
        return shape('polygon', attributes, parent);
    }

    function line(parent, points, className) {
        return shape('polyline', { points: points.map(function (point) {
            return project(...point).join(',');
        }).join(' '), class: className, fill: 'none' }, parent);
    }

    function wheel(parent, x, y) {
        const center = project(x, y, 19);
        const group = shape('g', { transform: 'translate(' + center.join(' ') + ') rotate(19)' }, parent);
        shape('ellipse', { cx: 0, cy: 0, rx: 14, ry: 22, class: 'vehicle-wheel' }, group);
        shape('ellipse', { cx: 0, cy: 0, rx: 7.5, ry: 14, class: 'vehicle-hub' }, group);
        shape('ellipse', { cx: 0, cy: 0, rx: 2, ry: 4, class: 'vehicle-wheel' }, group);
    }

    function vehicle(parent, pickup, paint) {
        const body = shape('g', { class: 'scene-vehicle' }, parent);
        wheel(body, -85, -47);
        wheel(body, 92, -47);
        polygon(body, [[-133, -46, 25], [135, -46, 25], [135, 46, 25], [-133, 46, 25]], 'vehicle-detail');
        polygon(body, [[-133, -46, 57], [127, -46, 57], [137, 46, 53], [-133, 46, 57]], 'vehicle-body', paint);
        polygon(body, [[-133, 46, 25], [137, 46, 25], [137, 46, 53], [-133, 46, 57]], 'vehicle-side');
        polygon(body, [[127, -46, 26], [137, 46, 25], [137, 46, 53], [127, -46, 57]], 'vehicle-body', paint);

        const rear = pickup ? -24 : -110;
        const roofRear = pickup ? -22 : -94;
        polygon(body, [[rear, -43, 57], [82, -43, 57], [50, -37, 110], [roofRear, -37, 110]], 'vehicle-body', paint);
        polygon(body, [[rear, 43, 57], [82, 43, 57], [50, 37, 110], [roofRear, 37, 110]], 'vehicle-side');
        polygon(body, [[roofRear, -37, 110], [50, -37, 110], [50, 37, 110], [roofRear, 37, 110]], 'vehicle-roof');
        polygon(body, [[82, -43, 57], [82, 43, 57], [50, 37, 110], [50, -37, 110]], 'vehicle-window');
        polygon(body, [[rear + 10, 44, 64], [24, 44, 64], [24, 38, 101], [roofRear + 10, 38, 101]], 'vehicle-window');
        polygon(body, [[30, 44, 64], [70, 44, 64], [46, 38, 101], [30, 38, 101]], 'vehicle-window');
        line(body, [[27, 46, 28], [27, 46, 62]], 'vehicle-detail');
        line(body, [[-52, 46, 28], [-52, 46, 61]], 'vehicle-detail');
        line(body, [[-40, 47, 55], [-25, 47, 55]], 'vehicle-detail');
        line(body, [[39, 47, 55], [53, 47, 55]], 'vehicle-detail');

        if (pickup) {
            polygon(body, [[-125, -37, 59], [-34, -37, 59], [-34, 37, 59], [-125, 37, 59]], 'vehicle-window');
            line(body, [[-129, -42, 65], [-29, -42, 65], [-29, 42, 65], [-129, 42, 65]], 'vehicle-detail');
            line(body, [[-117, -27, 60], [-43, -27, 60]], 'vehicle-detail');
            line(body, [[-117, 0, 60], [-43, 0, 60]], 'vehicle-detail');
            line(body, [[-117, 27, 60], [-43, 27, 60]], 'vehicle-detail');
        } else {
            line(body, [[-86, -30, 115], [38, -30, 115]], 'vehicle-detail');
            line(body, [[-86, 30, 115], [38, 30, 115]], 'vehicle-detail');
        }
        polygon(body, [[133, -27, 32], [139, 27, 32], [139, 27, 47], [133, -27, 47]], 'vehicle-window');
        line(body, [[132, -42, 50], [133, -28, 50]], 'vehicle-lamp');
        line(body, [[138, 28, 48], [139, 42, 48]], 'vehicle-lamp');
        line(body, [[-134, 34, 43], [-134, 44, 43]], 'vehicle-detail');
        wheel(body, -85, 49);
        wheel(body, 92, 49);
    }

    function create(options) {
        const pickup = options.vehicleId === 'raptor-2017';
        const environment = environments[options.modeId] || 'road';
        const id = 'darbot-mode-scene-' + (++sequence);
        const figure = document.createElement('figure');
        figure.className = 'mode-scene';
        figure.dataset.environment = environment;
        figure.dataset.vehicle = options.vehicleId;
        figure.dataset.entering = 'true';
        figure.addEventListener('animationend', function (event) {
            if (event.target === figure && event.animationName === 'darbot-scene-reveal') {
                delete figure.dataset.entering;
            }
        });
        const art = shape('svg', { viewBox: '0 0 640 300', class: 'mode-scene-art',
            'aria-hidden': 'true', focusable: 'false' }, figure);
        const defs = shape('defs', {}, art);
        const paint = shape('linearGradient', { id: id + '-paint', x1: '0%', y1: '0%', x2: '100%', y2: '100%' }, defs);
        shape('stop', { offset: '0%', 'stop-color': '#a7bdc8' }, paint);
        shape('stop', { offset: '48%', 'stop-color': '#718a9b' }, paint);
        shape('stop', { offset: '100%', 'stop-color': '#364b60' }, paint);

        polygon(art, [[-220, -105, -3], [220, -105, -3], [220, 105, -3], [-220, 105, -3]], 'scene-ground');
        polygon(art, [[-220, -74, 0], [220, -74, 0], [220, 74, 0], [-220, 74, 0]], 'scene-road');
        [-78, 78].forEach(function (y) { line(art, [[-220, y, 1], [220, y, 1]], 'scene-lane'); });
        [-95, -65, -35, 0, 35, 65, 95].forEach(function (y) {
            const points = [-220, -165, -110, -55, 0, 55, 110, 165, 220].map(function (x, index) {
                return [x, y + Math.sin(index * 0.9 + y) * 8, 0];
            });
            line(art, points, 'scene-contour');
        });
        [[-175, -70], [-160, 76], [158, -80], [175, 86]].forEach(function ([x, y]) {
            polygon(art, [[x - 16, y - 10, 0], [x + 18, y - 9, 0], [x + 7, y + 12, 0], [x - 10, y + 13, 0]], 'scene-rock');
            polygon(art, [[x - 16, y - 10, 0], [x - 4, y - 1, 18], [x + 18, y - 9, 0], [x + 7, y + 12, 0]], 'scene-rock');
        });
        [[-165, -88], [-120, -95], [153, 100], [185, 87]].forEach(function ([x, y]) {
            line(art, [[x - 5, y, 0], [x, y, 18], [x + 4, y, 0]], 'scene-grass');
        });
        const trailer = shape('g', { class: 'scene-trailer' }, art);
        line(trailer, [[-135, 0, 22], [-170, 0, 22]], 'vehicle-detail');
        polygon(trailer, [[-225, -32, 25], [-170, -32, 25], [-170, 32, 25], [-225, 32, 25]], 'vehicle-detail');
        polygon(trailer, [[-225, 32, 25], [-170, 32, 25], [-170, 32, 75], [-225, 32, 75]], 'vehicle-side');
        polygon(trailer, [[-225, -32, 75], [-170, -32, 75], [-170, 32, 75], [-225, 32, 75]], 'vehicle-roof');
        polygon(trailer, [[-170, -32, 25], [-170, 32, 25], [-170, 32, 75], [-170, -32, 75]], 'vehicle-body', 'url(#' + id + '-paint)');
        wheel(trailer, -201, 34);
        shape('ellipse', { cx: 329, cy: 198, rx: 156, ry: 31, class: 'scene-shadow', transform: 'rotate(18 329 198)' }, art);
        vehicle(art, pickup, 'url(#' + id + '-paint)');
        [[110, 68], [168, 32], [246, 62], [420, 28], [474, 86], [541, 128]].forEach(function ([x, y]) {
            shape('circle', { cx: x, cy: y, r: 2, class: 'scene-particle scene-snow' }, art);
            shape('path', { d: 'M' + x + ' ' + y + 'l-5 12', class: 'scene-particle scene-rain' }, art);
        });
        const caption = document.createElement('figcaption');
        caption.className = 'mode-scene-caption';
        caption.textContent = 'Original ' + (pickup ? 'pickup' : 'SUV') + ' mode illustration / not vehicle telemetry';
        figure.appendChild(caption);
        return figure;
    }

    root.DarbotModeScenes = Object.freeze({ create: create });
}(window));
