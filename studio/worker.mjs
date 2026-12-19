// SPDX-License-Identifier: GPL-3.0-only
import { analysePCM } from '../src/engine/audio.mjs';
self.onmessage=({data})=>self.postMessage(analysePCM(data.pcm,data.rate));
