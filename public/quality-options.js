(() => {
  const select = document.getElementById('previewSize');
  if (!select) return;
  if (![...select.options].some((item) => item.value === '2k')) {
    select.add(new Option('2K 2560×1440', '2k'));
    select.add(new Option('4K 3840×2160（较慢）', '4k'));
  }
  const baseConfig = window.config;
  if (typeof baseConfig === 'function') {
    window.config = function () {
      const value = baseConfig();
      const size = select.value;
      if (size === '2k') Object.assign(value.preview, { width: 2560, height: 1440 });
      if (size === '4k') Object.assign(value.preview, { width: 3840, height: 2160 });
      return value;
    };
  }
})();
