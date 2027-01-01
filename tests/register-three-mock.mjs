import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const mockThreeUrl = pathToFileURL(path.resolve(process.cwd(), 'tests/mocks/three.mjs')).href;

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'three') {
      return { url: mockThreeUrl, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});

function make2dContext() {
  const grad = { addColorStop() {} };
  return {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: '',
    textBaseline: '',
    globalAlpha: 1,
    fillRect() {},
    strokeRect() {},
    clearRect() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    arc() {},
    fill() {},
    stroke() {},
    fillText() {},
    createLinearGradient() { return grad; },
    createRadialGradient() { return grad; },
  };
}

globalThis.document = {
  createElement(tag) {
    if (tag === 'canvas') {
      return {
        width: 256,
        height: 256,
        getContext() { return make2dContext(); },
      };
    }
    return {};
  },
};
