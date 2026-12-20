/**
 * Socratic Platform - Video Player Controller (Telegram WebApp & Standalone)
 */

export async function initPlayer(playerId = 'mediaPlayer', sourceId = 'videoSource', loaderId = 'loadingContainer', textId = 'loadingText') {
    try {
        if (window.Telegram?.WebApp) {
            window.Telegram.WebApp.ready();
            window.Telegram.WebApp.expand();
        }

        const urlParams = new URLSearchParams(window.location.search);
        let videoUrl = urlParams.get('video');
        let origUrl = urlParams.get('orig');
        let thumbUrl = urlParams.get('thumb');

        if (!videoUrl && !origUrl) {
            let startParam = window.Telegram?.WebApp?.initDataUnsafe?.start_param || '';
            if (!startParam) {
                startParam = urlParams.get('tgWebAppStartParam') || urlParams.get('startapp') || '';
            }
            if (!startParam && window.location.hash) {
                const hashMatch = window.location.hash.match(/start_param=([A-Za-z0-9_-]+)/);
                if (hashMatch) startParam = decodeURIComponent(hashMatch[1]);
            }

            if (startParam && startParam.startsWith('p_')) {
                const shortcode = startParam.substring(2);
                origUrl = 'https://www.instagram.com/p/' + shortcode + '/';
            }
        }

        if (!videoUrl && origUrl) {
            try {
                const encodedOrig = encodeURIComponent(origUrl);
                const baseOrigin = window.location.hostname === 'identity.socratic.uz'
                    ? ''
                    : 'https://identity.socratic.uz';
                const apiUrl = `${baseOrigin}/api/instagram/video?url=${encodedOrig}`;
                const res = await fetch(apiUrl, { mode: 'cors' }).catch(() => null);
                if (res && res.ok) {
                    const data = await res.json();
                    if (data?.videoUrl) {
                        videoUrl = `${baseOrigin}/api/instagram/stream?url=${encodedOrig}`;
                    }
                    if (!thumbUrl && data?.thumbnailUrl) {
                        thumbUrl = `${baseOrigin}/api/instagram/stream?url=${encodedOrig}&kind=thumb`;
                    }
                }
            } catch (err) {
                console.error('[Socratic Player] Video metadata fetch error:', err);
            }
        }

        const player = document.getElementById(playerId);
        const source = document.getElementById(sourceId);
        const loader = document.getElementById(loaderId);

        if (videoUrl && player && source) {
            if (thumbUrl) {
                player.poster = thumbUrl;
            }
            source.src = videoUrl;
            player.removeAttribute('hidden');
            player.load();
            if (loader) loader.style.display = 'none';
            player.style.display = 'block';
            player.play().catch(() => {
                player.muted = true;
                player.play().catch(() => {});
            });
        } else if (loader) {
            const text = document.getElementById(textId);
            if (text) {
                text.innerText = text.getAttribute('data-not-found') || 'Video link not found';
            }
        }
    } catch (e) {
        console.error('[Socratic Player] Initialization error:', e);
    }
}

export function redirectIfTelegramStartParam() {
    if (typeof window === 'undefined' || window.location.pathname === '/player') return;
    const urlParams = new URLSearchParams(window.location.search);
    let startParam = window.Telegram?.WebApp?.initDataUnsafe?.start_param
        || urlParams.get('tgWebAppStartParam')
        || urlParams.get('startapp')
        || '';
    if (!startParam && window.location.hash) {
        const hashMatch = window.location.hash.match(/tgWebAppStartParam=([^&]+)/);
        if (hashMatch) startParam = decodeURIComponent(hashMatch[1]);
    }
    if (startParam && startParam.startsWith('p_')) {
        const shortcode = startParam.substring(2);
        const orig = encodeURIComponent(`https://www.instagram.com/p/${shortcode}/`);
        window.location.replace(`/player?orig=${orig}`);
    }
}

export function autoMountPlayer() {
    if (typeof document === 'undefined') return;
    const player = document.getElementById('mediaPlayer') || document.querySelector('main[player] video');
    if (player && !player._playerMounted) {
        player._playerMounted = true;
        initPlayer('mediaPlayer', 'videoSource', 'loadingContainer', 'loadingText');
    }
}
