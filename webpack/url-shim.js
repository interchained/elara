// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
function fileURLToPath(url) {
  if (typeof url === 'string') url = new URL(url);
  if (url.protocol !== 'file:') throw new Error('URL must be file:');
  return decodeURIComponent(url.pathname);
}

function pathToFileURL(path) {
  return new URL('file://' + path);
}

module.exports = {
  fileURLToPath,
  pathToFileURL,
  format: () => { throw new Error("format() unavailable"); }
};

