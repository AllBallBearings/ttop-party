import { synthesize } from './crashoutSamples.js';

const samples = synthesize();
postMessage(samples, Object.values(samples).flat().map(data => data.buffer));
close();
