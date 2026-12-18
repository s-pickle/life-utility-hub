/* ==========================================================================
   생활계산소 — 이미지 도구 (100% 브라우저 로컬 처리, 서버 전송 없음)
   · 이미지 압축 & 리사이즈
   · 이미지 포맷 변환 (PNG / JPG / WebP)
   · 투명 PNG 여백 자동 자르기 (Trim)
   ========================================================================== */
(function () {
  'use strict';

  var root = document.getElementById('image-tools');
  if (!root) return;

  var MIME = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
  var EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
  var TRIM_ALPHA_THRESHOLD = 8;
  var LABELS = { 'image/jpeg': 'JPG', 'image/png': 'PNG', 'image/webp': 'WebP' };

  function $(id) {
    return document.getElementById(id);
  }

  function toInt(value) {
    var n = parseInt(String(value == null ? '' : value).replace(/[^0-9]/g, ''), 10);
    return isFinite(n) && n > 0 ? n : 0;
  }

  function formatBytes(bytes) {
    var n = Number(bytes) || 0;
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1024 / 1024).toFixed(2) + ' MB';
  }

  function baseName(name) {
    return String(name || 'image').replace(/\.[^.]+$/, '') || 'image';
  }

  // 원본 비율을 유지하며 목표 크기 계산
  function computeTargetSize(origWidth, origHeight, targetWidth, targetHeight, keepRatio) {
    var w = toInt(targetWidth);
    var h = toInt(targetHeight);
    if (!w && !h) return { width: origWidth, height: origHeight };
    if (keepRatio) {
      if (w && !h) h = Math.max(1, Math.round((w * origHeight) / origWidth));
      else if (!w && h) w = Math.max(1, Math.round((h * origWidth) / origHeight));
      else {
        var scale = Math.min(w / origWidth, h / origHeight);
        w = Math.max(1, Math.round(origWidth * scale));
        h = Math.max(1, Math.round(origHeight * scale));
      }
    } else {
      if (!w) w = origWidth;
      if (!h) h = origHeight;
    }
    return { width: w, height: h };
  }

  // 투명 여백(알파 > threshold) 경계 상자 계산
  function trimBounds(imageData, alphaThreshold) {
    var threshold = typeof alphaThreshold === 'number' ? alphaThreshold : TRIM_ALPHA_THRESHOLD;
    var w = imageData.width;
    var h = imageData.height;
    var data = imageData.data;
    var minX = w;
    var minY = h;
    var maxX = -1;
    var maxY = -1;
    for (var y = 0; y < h; y++) {
      var rowOffset = y * w * 4;
      for (var x = 0; x < w; x++) {
        if (data[rowOffset + x * 4 + 3] > threshold) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0 || maxY < 0) return null;
    return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
  }

  function loadImageFile(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        resolve({ img: img, url: url });
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('이 브라우저에서 읽을 수 없는 이미지 형식입니다. (HEIC 등은 지원되지 않습니다)'));
      };
      img.src = url;
    });
  }

  function canvasToBlob(canvas, mime, quality) {
    return new Promise(function (resolve, reject) {
      if (canvas.toBlob) {
        canvas.toBlob(function (blob) {
          if (blob) resolve(blob);
          else reject(new Error('이미지를 변환하지 못했습니다. 형식(WebP 등)을 지원하는지 확인하세요.'));
        }, mime, quality);
      } else {
        reject(new Error('이 브라우저는 이미지 변환을 지원하지 않습니다.'));
      }
    });
  }

  function drawToCanvas(img, width, height, mime) {
    var canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    var ctx = canvas.getContext('2d');
    if (mime === 'image/jpeg') {
      // JPG는 투명을 지원하지 않으므로 흰색 배경을 채웁니다.
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, width, height);
    return canvas;
  }

  function setDownload(link, url, filename) {
    if (!link) return;
    if (!url) {
      link.classList.add('is-disabled');
      link.setAttribute('aria-disabled', 'true');
      link.removeAttribute('href');
      return;
    }
    link.href = url;
    link.setAttribute('download', filename);
    link.classList.remove('is-disabled');
    link.setAttribute('aria-disabled', 'false');
  }

  function wireDropzone(input, onFile) {
    var zone = input.closest('.dropzone');
    input.addEventListener('change', function () {
      if (input.files && input.files[0]) onFile(input.files[0]);
    });
    if (!zone) return;
    ['dragenter', 'dragover'].forEach(function (type) {
      zone.addEventListener(type, function (event) {
        event.preventDefault();
        zone.classList.add('is-dragover');
      });
    });
    ['dragleave', 'dragend'].forEach(function (type) {
      zone.addEventListener(type, function () {
        zone.classList.remove('is-dragover');
      });
    });
    zone.addEventListener('drop', function (event) {
      event.preventDefault();
      zone.classList.remove('is-dragover');
      var files = event.dataTransfer && event.dataTransfer.files;
      if (files && files[0]) onFile(files[0]);
    });
  }

  function isImageFile(file) {
    if (!file) return false;
    if (file.type && file.type.indexOf('image/') === 0) return true;
    return /\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(file.name || '');
  }

  /* ======================================================================
     도구 1 — 압축 & 리사이즈
     ====================================================================== */
  var compress = { img: null, file: null, srcUrl: null, outUrl: null, job: 0, ready: false };

  function initCompress() {
    var input = $('compress-file');
    if (!input) return;
    var quality = $('compress-quality');
    var qualityOut = $('compress-quality-out');
    var width = $('compress-width');
    var height = $('compress-height');
    var ratio = $('compress-ratio');
    var format = $('compress-format');
    var result = $('compress-result');
    var msg = $('compress-message');
    var origPreview = $('compress-orig-preview');
    var outPreview = $('compress-out-preview');

    wireDropzone(input, function (file) {
      if (!isImageFile(file)) {
        msg.textContent = '이미지 파일(PNG, JPG, WebP 등)만 선택할 수 있습니다.';
        msg.classList.remove('is-hidden');
        return;
      }
      loadImageFile(file)
        .then(function (loaded) {
          if (compress.srcUrl) URL.revokeObjectURL(compress.srcUrl);
          compress.img = loaded.img;
          compress.file = file;
          compress.srcUrl = loaded.url;
          compress.outUrl = null;
          compress.ready = true;
          $('compress-filename').textContent = file.name;
          if (origPreview) origPreview.src = loaded.url;
          if (width) width.placeholder = String(loaded.img.naturalWidth);
          if (height) height.placeholder = String(loaded.img.naturalHeight);
          setText('compress-orig-dims', loaded.img.naturalWidth + ' × ' + loaded.img.naturalHeight + ' px');
          setText('compress-orig-size', formatBytes(file.size));
          msg.classList.add('is-hidden');
          result.classList.remove('is-hidden');
          runCompress();
        })
        .catch(function (err) {
          msg.textContent = err.message;
          msg.classList.remove('is-hidden');
          result.classList.add('is-hidden');
        });
    });

    function setText(id, text) {
      var el = $(id);
      if (el) el.textContent = text;
    }

    function runCompress() {
      if (!compress.ready || !compress.img) return;
      var job = ++compress.job;
      var q = Math.min(1, Math.max(0.05, Number(quality.value) / 100));
      var keep = ratio ? ratio.checked : true;
      var size = computeTargetSize(
        compress.img.naturalWidth,
        compress.img.naturalHeight,
        width ? width.value : '',
        height ? height.value : '',
        keep
      );
      var fmt = format ? format.value : 'auto';
      var mime;
      if (fmt === 'auto') {
        mime = compress.file && compress.file.type === 'image/png' ? 'image/png' : 'image/jpeg';
      } else {
        mime = MIME[fmt] || 'image/jpeg';
      }

      var canvas = drawToCanvas(compress.img, size.width, size.height, mime);
      canvasToBlob(canvas, mime, mime === 'image/png' ? undefined : q)
        .then(function (blob) {
          if (job !== compress.job) return;
          if (compress.outUrl) URL.revokeObjectURL(compress.outUrl);
          compress.outUrl = URL.createObjectURL(blob);
          if (outPreview) outPreview.src = compress.outUrl;
          setText('compress-out-size', formatBytes(blob.size));
          setText('compress-out-dims', size.width + ' × ' + size.height + ' px (' + LABELS[mime] + ')');
          var diff = compress.file.size - blob.size;
          var pct = compress.file.size > 0 ? (diff / compress.file.size) * 100 : 0;
          var savingsEl = $('compress-savings');
          if (savingsEl) {
            savingsEl.textContent = (pct >= 0 ? '−' : '+') + Math.abs(pct).toFixed(1) + '%';
            savingsEl.style.color = pct >= 0 ? 'var(--accent)' : 'var(--danger)';
          }
          setText(
            'compress-summary',
            pct >= 0
              ? '원본 ' + formatBytes(compress.file.size) + ' → ' + formatBytes(blob.size) + ' (' + formatBytes(Math.abs(diff)) + ' 절감)'
              : '원본 ' + formatBytes(compress.file.size) + ' → ' + formatBytes(blob.size) + ' (' + formatBytes(Math.abs(diff)) + ' 증가)'
          );
          setDownload($('compress-download'), compress.outUrl, baseName(compress.file.name) + '-compressed.' + EXT[mime]);
          var note = $('compress-note');
          if (note) {
            if (mime === 'image/png') {
              note.textContent = 'PNG 출력은 무손실 형식이라 품질 슬라이더가 적용되지 않습니다. 용량을 줄이려면 출력 형식을 JPG 또는 WebP로 선택하거나 크기를 줄여 보세요.';
            } else if (pct < 0) {
              note.textContent = '원본보다 커졌습니다. 품질을 낮추거나 출력 형식을 WebP로 바꿔 보세요.';
            } else {
              note.textContent = '화질 손실이 거의 없는 압축입니다. EXIF(촬영 위치·기기 정보) 메타데이터는 결과물에서 제거됩니다.';
            }
          }
        })
        .catch(function (err) {
          if (job !== compress.job) return;
          msg.textContent = err.message;
          msg.classList.remove('is-hidden');
        });
    }

    if (quality) {
      quality.addEventListener('input', function () {
        if (qualityOut) qualityOut.textContent = quality.value;
        runCompress();
      });
    }
    [width, height, ratio, format].forEach(function (el) {
      if (el) {
        el.addEventListener('input', runCompress);
        el.addEventListener('change', runCompress);
      }
    });
  }

  /* ======================================================================
     도구 2 — 포맷 변환 (PNG / JPG / WebP)
     ====================================================================== */
  var convert = { img: null, file: null, srcUrl: null, outUrl: null, job: 0, ready: false };

  function initConvert() {
    var input = $('convert-file');
    if (!input) return;
    var format = $('convert-format');
    var quality = $('convert-quality');
    var qualityOut = $('convert-quality-out');
    var result = $('convert-result');
    var msg = $('convert-message');

    function setText(id, text) {
      var el = $(id);
      if (el) el.textContent = text;
    }

    wireDropzone(input, function (file) {
      if (!isImageFile(file)) {
        msg.textContent = '이미지 파일(PNG, JPG, WebP 등)만 선택할 수 있습니다.';
        msg.classList.remove('is-hidden');
        return;
      }
      loadImageFile(file)
        .then(function (loaded) {
          if (convert.srcUrl) URL.revokeObjectURL(convert.srcUrl);
          convert.img = loaded.img;
          convert.file = file;
          convert.srcUrl = loaded.url;
          convert.outUrl = null;
          convert.ready = true;
          $('convert-filename').textContent = file.name;
          setText('convert-orig-dims', loaded.img.naturalWidth + ' × ' + loaded.img.naturalHeight + ' px');
          setText('convert-orig-size', formatBytes(file.size));
          setText('convert-orig-format', LABELS[file.type] || (file.type ? file.type.replace('image/', '').toUpperCase() : '알 수 없음'));
          msg.classList.add('is-hidden');
          result.classList.remove('is-hidden');
          runConvert();
        })
        .catch(function (err) {
          msg.textContent = err.message;
          msg.classList.remove('is-hidden');
          result.classList.add('is-hidden');
        });
    });

    function runConvert() {
      if (!convert.ready || !convert.img) return;
      var job = ++convert.job;
      var fmt = format ? format.value : 'jpeg';
      var mime = MIME[fmt] || 'image/jpeg';
      var q = Math.min(1, Math.max(0.05, Number(quality ? quality.value : 90) / 100));
      if (quality) quality.disabled = mime === 'image/png';
      var canvas = drawToCanvas(convert.img, convert.img.naturalWidth, convert.img.naturalHeight, mime);
      canvasToBlob(canvas, mime, mime === 'image/png' ? undefined : q)
        .then(function (blob) {
          if (job !== convert.job) return;
          if (convert.outUrl) URL.revokeObjectURL(convert.outUrl);
          convert.outUrl = URL.createObjectURL(blob);
          var preview = $('convert-preview');
          if (preview) preview.src = convert.outUrl;
          setText('convert-out-size', formatBytes(blob.size));
          setText('convert-out-format', LABELS[mime]);
          setText('convert-out-dims', convert.img.naturalWidth + ' × ' + convert.img.naturalHeight + ' px');
          var diff = convert.file.size - blob.size;
          var pct = convert.file.size > 0 ? (diff / convert.file.size) * 100 : 0;
          setText(
            'convert-summary',
            '원본 ' + formatBytes(convert.file.size) + ' → ' + LABELS[mime] + ' ' + formatBytes(blob.size) +
              ' (' + (pct >= 0 ? '−' : '+') + Math.abs(pct).toFixed(1) + '%)'
          );
          setDownload($('convert-download'), convert.outUrl, baseName(convert.file.name) + '.' + EXT[mime]);
          var note = $('convert-note');
          if (note) {
            if (mime === 'image/jpeg') {
              note.textContent = 'JPG는 투명 영역을 지원하지 않아 투명한 부분이 흰색으로 채워집니다.';
            } else if (mime === 'image/png') {
              note.textContent = 'PNG는 무손실 형식이라 품질 설정이 적용되지 않습니다.';
            } else {
              note.textContent = 'WebP는 투명과 압축을 모두 지원해 같은 화질에서 용량이 가장 작은 편입니다. (구형 브라우저·일부 앱은 지원하지 않을 수 있습니다)';
            }
          }
        })
        .catch(function (err) {
          if (job !== convert.job) return;
          msg.textContent = err.message;
          msg.classList.remove('is-hidden');
        });
    }

    if (format) format.addEventListener('change', runConvert);
    if (quality) {
      quality.addEventListener('input', function () {
        if (qualityOut) qualityOut.textContent = quality.value;
        runConvert();
      });
    }
  }

  /* ======================================================================
     도구 3 — 투명 PNG 여백 자동 자르기 (Trim)
     ====================================================================== */
  var trim = { img: null, file: null, srcUrl: null, outUrl: null, job: 0, ready: false };

  function initTrim() {
    var input = $('trim-file');
    if (!input) return;
    var padding = $('trim-padding');
    var result = $('trim-result');
    var msg = $('trim-message');

    function setText(id, text) {
      var el = $(id);
      if (el) el.textContent = text;
    }

    wireDropzone(input, function (file) {
      if (!isImageFile(file)) {
        msg.textContent = '이미지 파일(PNG 등)만 선택할 수 있습니다.';
        msg.classList.remove('is-hidden');
        return;
      }
      loadImageFile(file)
        .then(function (loaded) {
          if (trim.srcUrl) URL.revokeObjectURL(trim.srcUrl);
          trim.img = loaded.img;
          trim.file = file;
          trim.srcUrl = loaded.url;
          trim.outUrl = null;
          trim.ready = true;
          $('trim-filename').textContent = file.name;
          setText('trim-before', loaded.img.naturalWidth + ' × ' + loaded.img.naturalHeight + ' px');
          msg.classList.add('is-hidden');
          result.classList.remove('is-hidden');
          runTrim();
        })
        .catch(function (err) {
          msg.textContent = err.message;
          msg.classList.remove('is-hidden');
          result.classList.add('is-hidden');
        });
    });

    function runTrim() {
      if (!trim.ready || !trim.img) return;
      var job = ++trim.job;
      var img = trim.img;
      var W = img.naturalWidth;
      var H = img.naturalHeight;
      var canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      var ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0);
      var imageData;
      try {
        imageData = ctx.getImageData(0, 0, W, H);
      } catch (err) {
        msg.textContent = '이 브라우저에서는 이미지 픽셀을 분석할 수 없습니다.';
        msg.classList.remove('is-hidden');
        return;
      }
      var box = trimBounds(imageData, TRIM_ALPHA_THRESHOLD);
      var note = $('trim-note');
      var download = $('trim-download');

      if (!box) {
        msg.textContent = '이미지가 완전히 투명합니다. 자를 내용이 없습니다.';
        msg.classList.remove('is-hidden');
        setDownload(download, null, '');
        return;
      }
      var isFull = box.x === 0 && box.y === 0 && box.width === W && box.height === H;
      if (isFull) {
        msg.textContent = '투명한 여백이 없어 자를 부분이 없습니다. (JPG처럼 불투명한 이미지는 여백을 감지할 수 없습니다)';
        msg.classList.remove('is-hidden');
        setDownload(download, null, '');
        setText('trim-after', W + ' × ' + H + ' px');
        setText('trim-removed', '0 px');
        setText('trim-size', '-');
        setText('trim-summary', '자를 여백이 없어 원본 그대로입니다.');
        if (note) note.textContent = '투명(알파) 채널이 있는 PNG에서만 여백을 자동으로 감지할 수 있습니다.';
        var preview0 = $('trim-preview');
        if (preview0) preview0.src = trim.srcUrl;
        if (trim.outUrl) {
          URL.revokeObjectURL(trim.outUrl);
          trim.outUrl = null;
        }
        return;
      }

      var pad = Math.min(200, toInt(padding ? padding.value : 0));
      var x = Math.max(0, box.x - pad);
      var y = Math.max(0, box.y - pad);
      // 오른쪽·아래쪽 경계가 이미지 밖으로 나가지 않도록 자름
      var w = Math.min(W, box.x + box.width + pad) - x;
      var h = Math.min(H, box.y + box.height + pad) - y;

      var out = document.createElement('canvas');
      out.width = w;
      out.height = h;
      var octx = out.getContext('2d');
      octx.drawImage(img, x, y, w, h, 0, 0, w, h);

      canvasToBlob(out, 'image/png')
        .then(function (blob) {
          if (job !== trim.job) return;
          if (trim.outUrl) URL.revokeObjectURL(trim.outUrl);
          trim.outUrl = URL.createObjectURL(blob);
          var preview = $('trim-preview');
          if (preview) preview.src = trim.outUrl;
          setText('trim-after', w + ' × ' + h + ' px');
          var removedX = W - w;
          var removedY = H - h;
          setText('trim-removed', '가로 ' + removedX + ' px · 세로 ' + removedY + ' px 제거');
          setText('trim-size', formatBytes(blob.size));
          setText(
            'trim-summary',
            '원본 ' + W + ' × ' + H + ' → ' + w + ' × ' + h + ' px (' +
              ((1 - (w * h) / (W * H)) * 100).toFixed(1) + '% 면적 감소)'
          );
          setDownload(download, trim.outUrl, baseName(trim.file.name) + '-trimmed.png');
          if (note) {
            note.textContent = pad > 0
              ? '투명 여백을 ' + pad + 'px 남겨 두고 잘랐습니다. 결과는 투명을 유지하는 PNG로 저장됩니다.'
              : '투명 여백을 모두 제거하고 PNG로 저장합니다. 여유를 두고 싶으면 여백 여유(px)를 늘려 보세요.';
          }
          msg.classList.add('is-hidden');
        })
        .catch(function (err) {
          if (job !== trim.job) return;
          msg.textContent = err.message;
          msg.classList.remove('is-hidden');
        });
    }

    if (padding) {
      padding.addEventListener('input', runTrim);
      padding.addEventListener('change', runTrim);
    }
  }

  initCompress();
  initConvert();
  initTrim();

  // 테스트·확장용 공개 API
  window.HubImage = {
    formatBytes: formatBytes,
    computeTargetSize: computeTargetSize,
    trimBounds: trimBounds
  };
})();
