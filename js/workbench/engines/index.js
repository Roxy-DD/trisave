'use strict';
// Register additional versioned engines here. Each receives the same context and
// returns { plan, forecast, evidence }. Keep old versions for historical replay.
module.exports = ({ registerEngine, adaptive }) => {
  registerEngine({ id: 'adaptive-1', version: '1.0.0', label: '自适应净流量模型', recommend: c => adaptive(c, 0.85) });
  registerEngine({ id: 'recent-1', version: '1.0.0', label: '近期加权模型', recommend: c => adaptive(c, 0.65) });
};
