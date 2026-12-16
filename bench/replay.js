// Bundled only by the benchmark server, in the same module as the game.
async function runBenchmark() {
  const report = document.createElement('pre');
  report.style.cssText =
    'position:fixed;left:0;top:0;background:#070d18dc;color:white;font:14px monospace;padding:8px;margin:0;z-index:100;white-space:pre-wrap';
  document.body.append(report);
  const log = (...x) => (report.textContent += x.join(' ') + '\n');
  const frame = () => new Promise(requestAnimationFrame);
  const now = () => performance.now();
  const readyAt = now();
  // Leave an equal two-second title dwell for normal shader preparation.
  // With ?cold, enter on the first frame before idle work starts.
  if (!new URLSearchParams(location.search).has('cold')) {
    while (now() - readyAt < 2000) await frame();
  }
  panel = 'benchmark';
  const avg = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;
  const pct = (arr, q) => arr.slice().sort((a, b) => a - b)[Math.ceil(q * arr.length) - 1];
  const f = (v) => v.toFixed(2);
  const arenas = ['木桩', '精英', '首领'];
  const times = [];
  const render = world.gpu.render.bind(world.gpu);
  let renderMs = 0;
  world.gpu.render = (...args) => {
    const before = now();
    const result = render(...args);
    renderMs += now() - before;
    return result;
  };
  function begin(n) {
    const t0 = now();
    let seed = 7531;
    Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    t = 0;
    renderMs = 0;
    // Gameplay random draws must not depend on decoration allocation or pooling.
    let combatSeed = 9129;
    const rng = () => (combatSeed = (Math.imul(combatSeed, 1664525) + 1013904223) >>> 0) / 4294967296;
    battle = new Battle({ training: true, arena: n, emit, rng });
    seed = 7531;
    draw(0);
    return now() - t0;
  }
  const actions = { 0: 'pierce', 34: 'pierce', 59: 'spin', 151: 'quake', 225: 'ult' };
  function replay(i) {
    renderMs = 0;
    const before = now();
    if (actions[i]) battle.press(actions[i]);
    const input = { x: i < 30 || (i > 85 && i < 145) ? 1 : 0, z: 0, attack: i >= 138 && i < 146 };
    for (let j = 0; j < 2; j++) battle.step(1 / 120, input);
    const pre = now();
    world.draw(battle, 1 / 60);
    const post = now();
    fx.draw(battle, 1 / 60, (t += 1 / 60));
    const ui = now();
    updateUI(1 / 60);
    const end = now();
    const stats = world.gpu.info.render;
    return [end - before, renderMs, post - pre - renderMs, ui - post, end - ui, stats.drawCalls, stats.triangles];
  }
  game.classList.add('play');
  log(
    world.backend,
    $('world').width + '×' + $('world').height,
    '每幕 300 帧 · 毫秒',
    '就绪',
    f(readyAt),
    '标题停留',
    f(now() - readyAt),
  );
  for (let n = 0; n < 3; n++) {
    await frame();
    const entry = begin(n);
    const start = await frame();
    const rows = [],
      intervals = [];
    let lastFrame = start;
    for (let i = 0; i < 300; i++) {
      rows.push(replay(i));
      const ts = await frame();
      intervals.push(ts - lastFrame);
      lastFrame = ts;
    }
    const means = rows[0].map((_, i) => avg(rows.map((r) => r[i])));
    log(
      arenas[n],
      '首次',
      f(entry),
      'fps',
      f(1000 / avg(intervals)),
      '帧间隔P95',
      f(pct(intervals, 0.95)),
      'CPU均值/P95/峰值',
      [
        means[0],
        pct(
          rows.map((r) => r[0]),
          0.95,
        ),
        Math.max(...rows.map((r) => r[0])),
      ]
        .map(f)
        .join('/'),
    );
    log('  提交/场景/特效/HUD/绘制数/三角形', means.slice(1).map(f).join('/'), '命中', battle.hits);
  }
  for (let i = 0; i < 15; i++) {
    await frame();
    times.push(begin(i % 3));
  }
  log('再次进场 CPU 中位数/P95', f(pct(times, 0.5)), f(pct(times, 0.95)));
  // Sustained throughput without refresh-rate limits. Wait for submitted
  // work every six frames so that queue build-up cannot inflate the result.
  const queue = world.gpu.backend.device?.queue;
  if (queue) {
    for (let n = 0; n < 3; n++) {
      begin(n);
      await queue.onSubmittedWorkDone();
      const start = now();
      for (let i = 0; i < 120; i++) {
        replay(i);
        if (i % 6 === 5) await queue.onSubmittedWorkDone();
      }
      log(arenas[n], '批量每帧', f((now() - start) / 120));
    }
  }
  log('测试完成');
}
