(function () {
  'use strict';

  var isSubpage = function () {
    return document.body && document.body.dataset.page === 'case-study';
  };

  var parse = function (value) {
    if (typeof value !== 'string') {
      return null;
    }

    var trimmed = value.trim();

    if (!trimmed) {
      return null;
    }

    try {
      return new URL(trimmed, window.location.href);
    } catch (error) {
      return null;
    }
  };

  var safeUrl = function (value) {
    var parsed = parse(value);

    if (
      !parsed ||
      (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')
    ) {
      return '';
    }

    return String(value).trim();
  };

  var resolveSrc = function (value) {
    var url = safeUrl(value);

    if (!url || url.charAt(0) === '#') {
      return url;
    }

    if (/^(?:[a-z]+:)?\/\//i.test(url)) {
      return url;
    }

    if (isSubpage()) {
      if (/^\.\.\//.test(url)) {
        return url;
      }

      return '../' + url.replace(/^\.?\//, '');
    }

    return url;
  };

  var hostOf = function (parsed) {
    return parsed.hostname.replace(/^www\./i, '').toLowerCase();
  };

  var youtubeId = function (parsed) {
    var host = hostOf(parsed);

    if (host === 'youtu.be') {
      return parsed.pathname.split('/').filter(Boolean)[0] || '';
    }

    if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      var queryId = parsed.searchParams.get('v');

      if (queryId) {
        return queryId;
      }

      var parts = parsed.pathname.split('/').filter(Boolean);

      if (
        parts[0] === 'embed' ||
        parts[0] === 'shorts' ||
        parts[0] === 'live'
      ) {
        return parts[1] || '';
      }
    }

    return '';
  };

  var isVideoFile = function (url) {
    return /\.(mp4|webm|ogv|ogg|mov|m4v)(?:[?#]|$)/i.test(url);
  };

  var isAudioFile = function (url) {
    return /\.(mp3|m4a|aac|ogg|oga|wav|flac|opus)(?:[?#]|$)/i.test(url);
  };

  var parseVideo = function (value) {
    var parsed = parse(value);

    if (!parsed) {
      return null;
    }

    var host = hostOf(parsed);
    var id = youtubeId(parsed);

    if (id) {
      return {
        provider: 'youtube',
        label: 'YouTube',
        id: id,
        thumbnail:
          'https://i.ytimg.com/vi/' +
          encodeURIComponent(id) +
          '/hqdefault.jpg',
        embedUrl:
          'https://www.youtube-nocookie.com/embed/' +
          encodeURIComponent(id) +
          '?autoplay=1&rel=0'
      };
    }

    if (host === 'vimeo.com' || host === 'player.vimeo.com') {
      var vimeo = parsed.pathname.match(/(\d+)/);

      if (vimeo) {
        return {
          provider: 'vimeo',
          label: 'Vimeo',
          id: vimeo[1],
          thumbnail: '',
          embedUrl:
            'https://player.vimeo.com/video/' +
            encodeURIComponent(vimeo[1]) +
            '?autoplay=1'
        };
      }
    }

    if (host === 'instagram.com') {
      var instagram = parsed.pathname.match(
        /^\/(p|reel|tv)\/([A-Za-z0-9_-]+)/
      );

      if (instagram) {
        return {
          provider: 'instagram',
          label: 'Instagram',
          id: instagram[2],
          thumbnail:
            'https://www.instagram.com/p/' +
            instagram[2] +
            '/media/?size=l',
          embedUrl:
            'https://www.instagram.com/' +
            instagram[1] +
            '/' +
            instagram[2] +
            '/embed/'
        };
      }
    }

    if (host === 'tiktok.com' || host === 'm.tiktok.com') {
      var tiktok = parsed.pathname.match(/\/video\/(\d+)/);

      if (tiktok) {
        return {
          provider: 'tiktok',
          label: 'TikTok',
          id: tiktok[1],
          thumbnail: '',
          embedUrl:
            'https://www.tiktok.com/player/v1/' +
            encodeURIComponent(tiktok[1]) +
            '?autoplay=1'
        };
      }

      return {
        provider: 'tiktok',
        label: 'TikTok',
        id: '',
        thumbnail: '',
        embedUrl: ''
      };
    }

    if (host === 'vm.tiktok.com' || host === 'vt.tiktok.com') {
      return {
        provider: 'tiktok',
        label: 'TikTok',
        id: '',
        thumbnail: '',
        embedUrl: ''
      };
    }

    if (isVideoFile(parsed.href)) {
      return {
        provider: 'video',
        label: 'Video',
        id: '',
        thumbnail: '',
        embedUrl: '',
        directUrl: String(value).trim()
      };
    }

    return {
      provider: 'link',
      label: host,
      id: '',
      thumbnail: '',
      embedUrl: ''
    };
  };

  var parseAudio = function (value) {
    var parsed = parse(value);

    if (!parsed) {
      return null;
    }

    var host = hostOf(parsed);

    if (host === 'open.spotify.com') {
      var spotifyPath = parsed.pathname.replace(
        /^\/intl-[^/]+\//,
        '/'
      );
      var spotify = spotifyPath.match(
        /^\/(track|album|playlist|episode|show)\/([A-Za-z0-9]+)/
      );

      if (spotify) {
        return {
          provider: 'spotify',
          label: 'Spotify',
          height:
            spotify[1] === 'track' || spotify[1] === 'episode'
              ? 152
              : 352,
          embedUrl:
            'https://open.spotify.com/embed/' +
            spotify[1] +
            '/' +
            spotify[2]
        };
      }
    }

    if (isAudioFile(parsed.href)) {
      return {
        provider: 'file',
        label: 'Audio',
        src: String(value).trim()
      };
    }

    return {
      provider: 'link',
      label: host,
      src: String(value).trim()
    };
  };

  window.portfolioMedia = {
    parseVideo: parseVideo,
    parseAudio: parseAudio,
    safeUrl: safeUrl,
    resolveSrc: resolveSrc
  };
})();
