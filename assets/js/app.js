const DEFAULT_ITEMS = [
  { id: 'rice', name: '大米', price: 38, icon: '🍚', unit: '袋' },
  { id: 'egg', name: '鸡蛋', price: 8, icon: '🥚', unit: '份' },
  { id: 'cola', name: '可乐', price: 4, icon: '🥤', unit: '瓶' },
  { id: 'salted_egg', name: '咸鸭蛋', price: 3, icon: '🪺', unit: '只' }
];

let items = loadItems();
let currentTarget = 30;
let currentFilter = 'all';
let cart = {};

function loadItems() {
  const saved = localStorage.getItem('lxj_calc_items');
  if (saved) {
    try { return JSON.parse(saved); } catch (e) {}
  }
  return JSON.parse(JSON.stringify(DEFAULT_ITEMS));
}

function saveItems() {
  localStorage.setItem('lxj_calc_items', JSON.stringify(items));
}

function resetToDefaults() {
  if (confirm('确认恢复默认商品及单价？')) {
    items = JSON.parse(JSON.stringify(DEFAULT_ITEMS));
    saveItems();
    initUI();
    runCalculation();
    showToast('已恢复默认');
  }
}

function addNewItem() {
  const nameInput = document.getElementById('new-item-name');
  const iconInput = document.getElementById('new-item-icon');
  const priceInput = document.getElementById('new-item-price');

  const name = nameInput.value.trim();
  const icon = iconInput.value.trim() || '🛍️';
  const price = parseFloat(priceInput.value);

  if (!name || isNaN(price) || price <= 0) {
    alert('请输入正确的名称和单价');
    return;
  }

  items.push({ id: 'item_' + Date.now(), name, price, icon, unit: '份' });
  saveItems();
  nameInput.value = '';
  priceInput.value = '';
  initUI();
  runCalculation();
  showToast('已添加 ' + name);
}

function deleteItem(index) {
  if (items.length <= 1) {
    alert('请至少保留一种商品');
    return;
  }
  const item = items[index];
  if (confirm(`删除“${item.name}”？`)) {
    delete cart[item.id];
    items.splice(index, 1);
    saveItems();
    initUI();
    runCalculation();
  }
}

function updateItemPrice(index, newPrice) {
  const p = parseFloat(newPrice);
  if (isNaN(p) || p <= 0) return;
  items[index].price = p;
  saveItems();
  renderPriceStrip();
  runCalculation();
  updateCartDisplay();
}

function switchTab(tabId, el) {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));

  const targetBtn = el || document.querySelector(`.tab-btn[data-tab="${tabId}"]`);
  if (targetBtn) targetBtn.classList.add('active');

  const pane = document.getElementById(tabId);
  if (pane) pane.classList.add('active');

  if (tabId === 'tab-cart') renderCart();
  else if (tabId === 'tab-ref') renderRefTable();
}

function selectPreset(val) {
  currentTarget = val;
  document.getElementById('target-amount-input').value = val;
  document.querySelectorAll('.preset-btn').forEach(btn => {
    if (btn.textContent.includes(`¥${val}`)) btn.classList.add('active');
    else btn.classList.remove('active');
  });
  runCalculation();
}

function adjustAmount(delta) {
  let val = (parseInt(document.getElementById('target-amount-input').value, 10) || 30) + delta;
  if (val < 30) val = 30;
  document.getElementById('target-amount-input').value = val;
  onCustomAmountChange();
}

function onCustomAmountChange() {
  let val = parseInt(document.getElementById('target-amount-input').value, 10);
  if (isNaN(val) || val <= 0) val = 30;
  currentTarget = val;

  document.querySelectorAll('.preset-btn').forEach(btn => {
    if (btn.textContent.includes(`¥${val}`) && val % 30 === 0) btn.classList.add('active');
    else btn.classList.remove('active');
  });
  runCalculation();
}

function setFilter(filter, el) {
  currentFilter = filter;
  document.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
  if (el) el.classList.add('active');
  runCalculation();
}

function solveCombinations(target, itemList, maxResults = 120) {
  const sorted = [...itemList].sort((a, b) => b.price - a.price);
  const n = sorted.length;
  const solutions = [];

  function dfs(idx, curSum, curCounts) {
    if (curSum === target) {
      const full = [...curCounts];
      while (full.length < n) full.push(0);
      solutions.push({
        counts: full,
        items: sorted,
        totalPrice: curSum,
        totalItems: full.reduce((a, b) => a + b, 0)
      });
      return;
    }
    if (idx >= n || curSum > target) return;

    const maxC = Math.floor((target - curSum) / sorted[idx].price);
    for (let c = maxC; c >= 0; c--) {
      curCounts.push(c);
      dfs(idx + 1, curSum + c * sorted[idx].price, curCounts);
      curCounts.pop();
      if (solutions.length >= maxResults) return;
    }
  }

  dfs(0, 0, []);
  return solutions;
}

function runCalculation() {
  const container = document.getElementById('solution-container');
  const summary = document.getElementById('solution-summary');
  const target = currentTarget;

  let notMultipleNotice = '';
  if (target % 30 !== 0) {
    const lower = Math.floor(target / 30) * 30;
    const upper = Math.ceil(target / 30) * 30;
    notMultipleNotice = `（非30倍数，建议 ¥${upper} 或 ¥${lower}）`;
  }

  const allSolutions = solveCombinations(target, items);

  if (allSolutions.length === 0) {
    summary.innerHTML = `<span>面额 ¥${target} ${notMultipleNotice}</span><span style="color:#ef4444;">无匹配组合</span>`;
    container.innerHTML = `
      <div class="empty-state">
        <div>未找到刚好凑齐 ¥${target} 的组合</div>
      </div>
    `;
    return;
  }

  let filtered = [...allSolutions];
  if (currentFilter === 'fewest') {
    filtered.sort((a, b) => a.totalItems - b.totalItems);
  } else if (currentFilter === 'most') {
    filtered.sort((a, b) => b.totalItems - a.totalItems);
  } else if (currentFilter === 'rice') {
    filtered = filtered.filter(sol => {
      const riceIdx = sol.items.findIndex(i => i.id === 'rice' || i.name.includes('米'));
      return riceIdx !== -1 && sol.counts[riceIdx] > 0;
    });
    filtered.sort((a, b) => a.totalItems - b.totalItems);
  } else if (currentFilter === 'egg') {
    filtered = filtered.filter(sol => {
      const eggIdx = sol.items.findIndex(i => i.id === 'egg' || i.name.includes('蛋'));
      return eggIdx !== -1 && sol.counts[eggIdx] > 0;
    });
    filtered.sort((a, b) => a.totalItems - b.totalItems);
  } else if (currentFilter === 'snack') {
    filtered = filtered.filter(sol => {
      const riceIdx = sol.items.findIndex(i => i.id === 'rice' || i.name.includes('米'));
      return riceIdx === -1 || sol.counts[riceIdx] === 0;
    });
    filtered.sort((a, b) => a.totalItems - b.totalItems);
  } else {
    filtered.sort((a, b) => {
      const distinctA = a.counts.filter(c => c > 0).length;
      const distinctB = b.counts.filter(c => c > 0).length;
      if (distinctB !== distinctA) return distinctB - distinctA;
      return a.totalItems - b.totalItems;
    });
  }

  if (filtered.length === 0) {
    summary.innerHTML = `<span>面额 ¥${target}</span><span>当前筛选下暂无组合</span>`;
    container.innerHTML = `
      <div class="empty-state">
        <div>当前筛选下无结果，可切换回“推荐搭配”</div>
      </div>
    `;
    return;
  }

  const tickets = Math.floor(target / 30);
  summary.innerHTML = `
    <span>目标 <b>¥${target}</b> · 共 <b>${allSolutions.length}</b> 种组合 ${notMultipleNotice}</span>
    <span style="color:var(--primary); font-weight:700;">用券 ${tickets} 张</span>
  `;

  let html = '';
  const minItems = Math.min(...filtered.map(f => f.totalItems));

  filtered.slice(0, 30).forEach((sol, index) => {
    const isFirst = index === 0;
    let tag = '';
    if (isFirst) {
      tag = '<span class="badge-tag rec">推荐</span>';
    } else if (sol.totalItems === minItems) {
      tag = '<span class="badge-tag fewest">件数少</span>';
    }

    let itemsHtml = '';
    let plainTextArr = [];
    sol.items.forEach((item, idx) => {
      const qty = sol.counts[idx];
      if (qty > 0) {
        plainTextArr.push(`${item.name}×${qty}`);
        itemsHtml += `
          <div class="item-block">
            <div class="left">
              <span>${item.icon}</span>
              <span>${item.name}</span>
            </div>
            <div style="text-align:right;">
              <span class="qty">×${qty}</span>
              <div class="subtotal">¥${qty * item.price}</div>
            </div>
          </div>
        `;
      }
    });

    const plainSummary = `${plainTextArr.join(' + ')} = ¥${sol.totalPrice}`;
    const solDataJson = encodeURIComponent(JSON.stringify(
      sol.items.map((it, i) => ({ id: it.id, qty: sol.counts[i] }))
    ));

    html += `
      <div class="solution-card ${isFirst ? 'highlight' : ''}">
        <div class="solution-header">
          <div class="solution-title">
            <span>组合 ${index + 1}</span>
            ${tag}
          </div>
          <div class="solution-price">¥${sol.totalPrice}</div>
        </div>

        <div class="solution-items-grid">
          ${itemsHtml}
        </div>

        <div class="solution-footer">
          <div>共 <b>${sol.totalItems}</b> 件</div>
          <div class="solution-footer-actions">
            <button class="action-btn" onclick="copyText('${plainSummary}')">复制</button>
            <button class="action-btn primary" onclick="applySolutionToCart('${solDataJson}')">放入自选</button>
          </div>
        </div>
      </div>
    `;
  });

  container.innerHTML = html;
}

function applySolutionToCart(encoded) {
  try {
    const list = JSON.parse(decodeURIComponent(encoded));
    cart = {};
    list.forEach(entry => {
      if (entry.qty > 0) cart[entry.id] = entry.qty;
    });
    renderCart();
    switchTab('tab-cart');
    showToast('已载入');
  } catch (e) {}
}

function renderCart() {
  const grid = document.getElementById('cart-items-grid');
  let html = '';
  items.forEach(item => {
    const count = cart[item.id] || 0;
    html += `
      <div class="cart-item-card">
        <div class="cart-item-info">
          <div class="cart-item-icon">${item.icon}</div>
          <div>
            <div class="cart-item-name">${item.name}</div>
            <div class="cart-item-price">¥${item.price} / ${item.unit || '份'}</div>
          </div>
        </div>
        <div class="cart-counter">
          <button class="count-btn" onclick="updateCartCount('${item.id}', -1)">-</button>
          <div class="count-value" id="cart-count-${item.id}">${count}</div>
          <button class="count-btn plus" onclick="updateCartCount('${item.id}', 1)">+</button>
        </div>
      </div>
    `;
  });
  grid.innerHTML = html;
  updateCartDisplay();
}

function updateCartCount(id, delta) {
  const cur = cart[id] || 0;
  const next = Math.max(0, cur + delta);
  if (next === 0) delete cart[id];
  else cart[id] = next;
  const el = document.getElementById(`cart-count-${id}`);
  if (el) el.textContent = next;
  updateCartDisplay();
}

function clearCart() {
  cart = {};
  renderCart();
  showToast('已清空');
}

function updateCartDisplay() {
  let total = 0;
  items.forEach(item => {
    const c = cart[item.id] || 0;
    if (c > 0) total += c * item.price;
  });

  const totalDisplay = document.getElementById('cart-total-display');
  const ticketDisplay = document.getElementById('cart-ticket-display');
  const statusBox = document.getElementById('cart-status-box');

  if (!totalDisplay || !ticketDisplay || !statusBox) return;

  totalDisplay.textContent = `¥${total}`;
  const usedTickets = Math.floor(total / 30);
  const ticketDeduct = usedTickets * 30;
  ticketDisplay.textContent = `${usedTickets} 张 (¥${ticketDeduct})`;

  if (total === 0) {
    statusBox.innerHTML = `<div style="font-size:12px; color:#94a3b8; margin-top:6px;">请点选下方商品数量</div>`;
    return;
  }

  if (total % 30 === 0) {
    statusBox.innerHTML = `
      <div class="status-alert perfect">
        刚好 <b>¥${total}</b>，可直接使用 <b>${usedTickets} 张券</b>
      </div>
    `;
    triggerConfetti();
  } else {
    const nextTarget = (usedTickets + 1) * 30;
    const gap = nextTarget - total;
    const outOfPocket = total - ticketDeduct;

    const gapCombos = solveCombinations(gap, items, 4);

    let combosHtml = '';
    if (gapCombos.length > 0) {
      gapCombos.sort((a, b) => a.totalItems - b.totalItems);
      gapCombos.slice(0, 3).forEach(c => {
        const parts = [];
        const addActions = [];
        c.items.forEach((it, idx) => {
          const cnt = c.counts[idx];
          if (cnt > 0) {
            parts.push(`${it.name}+${cnt}`);
            addActions.push({ id: it.id, cnt });
          }
        });
        const encodedAction = encodeURIComponent(JSON.stringify(addActions));
        combosHtml += `
          <div class="gap-combo-row">
            <div>${parts.join('，')} <span style="color:#4ade80;">(+¥${gap})</span></div>
            <button class="gap-add-btn" onclick="applyGapAdd('${encodedAction}')">+ 加入</button>
          </div>
        `;
      });
    }

    statusBox.innerHTML = `
      <div class="status-alert need-more">
        当前 ¥${total}（抵扣 ${usedTickets} 张券，余 ¥${outOfPocket}）<br>
        差 <b>¥${gap}</b> 凑满下一档 ¥${nextTarget}
      </div>
      ${combosHtml ? `
        <div class="gap-box">
          <div class="gap-title">凑整推荐：</div>
          <div class="gap-combos">${combosHtml}</div>
        </div>
      ` : ''}
    `;
  }
}

function applyGapAdd(encoded) {
  try {
    const adds = JSON.parse(decodeURIComponent(encoded));
    adds.forEach(a => {
      cart[a.id] = (cart[a.id] || 0) + a.cnt;
    });
    renderCart();
    showToast('已凑整');
  } catch (e) {}
}

function copyCartText() {
  let parts = [];
  let total = 0;
  items.forEach(item => {
    const c = cart[item.id] || 0;
    if (c > 0) {
      parts.push(`${item.name}×${c}`);
      total += c * item.price;
    }
  });
  if (parts.length === 0) {
    showToast('购物车为空');
    return;
  }
  const tickets = Math.floor(total / 30);
  const rem = total % 30;
  const text = `选购清单：${parts.join('，')}。总计 ¥${total}，用 ${tickets} 张券${rem === 0 ? '' : `，余 ¥${rem}`}。`;
  copyText(text);
}

function renderRefTable() {
  const tbody = document.getElementById('ref-table-body');
  const amounts = [30, 60, 90, 120, 150, 180, 210, 240];
  let html = '';

  amounts.forEach(amt => {
    const sols = solveCombinations(amt, items, 10);
    if (sols.length > 0) {
      sols.sort((a, b) => a.totalItems - b.totalItems);
      const best = sols[0];
      const parts = [];
      best.items.forEach((it, idx) => {
        if (best.counts[idx] > 0) parts.push(`${it.name}×${best.counts[idx]}`);
      });
      const solDataJson = encodeURIComponent(JSON.stringify(
        best.items.map((it, i) => ({ id: it.id, qty: best.counts[i] }))
      ));

      html += `
        <tr>
          <td>
            <span class="ref-badge">¥${amt}</span>
            <span style="color:var(--text-muted); font-size:11px;">(${amt / 30}张)</span>
          </td>
          <td><b>${parts.join(' + ')}</b></td>
          <td>${best.totalItems} 件</td>
          <td>
            <button class="action-btn" style="padding:2px 7px;" onclick="applySolutionToCart('${solDataJson}')">选购</button>
          </td>
        </tr>
      `;
    }
  });
  tbody.innerHTML = html;
}

function renderSettings() {
  const container = document.getElementById('settings-items-list');
  let html = '';
  items.forEach((item, index) => {
    html += `
      <div class="setting-item">
        <div class="setting-info">
          <span style="font-size:20px;">${item.icon}</span>
          <div>
            <div style="font-weight:700; font-size:13.5px;">${item.name}</div>
            <div style="font-size:11.5px; color:var(--text-muted);">单位：${item.unit || '份'}</div>
          </div>
        </div>
        <div style="display:flex; align-items:center; gap:8px;">
          <span style="font-weight:700; font-size:13px;">¥</span>
          <input type="number" class="setting-input" value="${item.price}" step="0.5" min="0.1" onchange="updateItemPrice(${index}, this.value)">
          <button class="action-btn" style="color:#ef4444; border-color:#fecaca;" onclick="deleteItem(${index})">删除</button>
        </div>
      </div>
    `;
  });
  container.innerHTML = html;
}

function renderPriceStrip() {
  const strip = document.getElementById('price-strip');
  let html = '';
  items.slice(0, 4).forEach(item => {
    html += `
      <div class="price-pill">
        <div class="icon">${item.icon}</div>
        <div class="name">${item.name}</div>
        <div class="val">¥${item.price}</div>
      </div>
    `;
  });
  strip.innerHTML = html;
}

function showToast(msg) {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 1800);
}

function copyText(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => {
      showToast('已复制');
    }).catch(() => fallbackCopy(text));
  } else {
    fallbackCopy(text);
  }
}

function fallbackCopy(text) {
  const input = document.createElement('textarea');
  input.value = text;
  document.body.appendChild(input);
  input.select();
  document.execCommand('copy');
  document.body.removeChild(input);
  showToast('已复制');
}

function triggerConfetti() {
  const canvas = document.getElementById('confetti-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;

  const particles = [];
  const colors = ['#22c55e', '#38bdf8', '#f59e0b', '#ec4899'];

  for (let i = 0; i < 45; i++) {
    particles.push({
      x: canvas.width / 2,
      y: canvas.height / 3,
      r: Math.random() * 5 + 3,
      dx: (Math.random() - 0.5) * 10,
      dy: (Math.random() - 0.8) * 12,
      color: colors[Math.floor(Math.random() * colors.length)],
      tilt: Math.random() * 10,
      tiltAngle: 0,
      tiltAngleInc: Math.random() * 0.1 + 0.05
    });
  }

  let frame = 0;
  function animate() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    let alive = false;
    particles.forEach(p => {
      p.x += p.dx;
      p.y += p.dy;
      p.dy += 0.35;
      p.tiltAngle += p.tiltAngleInc;
      p.tilt = Math.sin(p.tiltAngle) * 10;

      if (p.y < canvas.height) {
        alive = true;
        ctx.beginPath();
        ctx.lineWidth = p.r;
        ctx.strokeStyle = p.color;
        ctx.moveTo(p.x + p.tilt + p.r, p.y);
        ctx.lineTo(p.x + p.tilt, p.y + p.tilt + p.r);
        ctx.stroke();
      }
    });

    frame++;
    if (alive && frame < 80) {
      requestAnimationFrame(animate);
    } else {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }
  animate();
}

function initUI() {
  renderPriceStrip();
  renderSettings();
  renderCart();
  renderRefTable();
}

initUI();
runCalculation();
