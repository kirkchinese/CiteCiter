window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.client-voice.js", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
let owner;
let outside;
function setOutsideVoice(port) {
	outside = port;
	return () => {
		if (outside === port) outside = void 0;
	};
}
function claimVoice(key, stop) {
	if (owner?.key === key) return;
	const previous = owner;
	const mine = {
		key,
		stop
	};
	owner = mine;
	previous?.unfollow?.();
	previous?.stop();
	outside?.silence();
	if (owner === mine) mine.unfollow = outside?.follow(() => {
		if (owner === mine) {
			releaseVoice(key);
			stop();
		}
	});
}
function releaseVoice(key) {
	if (owner?.key !== key) return;
	owner.unfollow?.();
	owner = void 0;
}

Object.defineProperty(exports, 'claimVoice', {
  enumerable: true,
  get: function () {
    return claimVoice;
  }
});
Object.defineProperty(exports, 'releaseVoice', {
  enumerable: true,
  get: function () {
    return releaseVoice;
  }
});
Object.defineProperty(exports, 'setOutsideVoice', {
  enumerable: true,
  get: function () {
    return setOutsideVoice;
  }
});
return module.exports; } });
