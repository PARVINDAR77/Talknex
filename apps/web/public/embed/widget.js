(function () {
  'use strict';

  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.__emperorNexusWidgetLoaded) return;
  window.__emperorNexusWidgetLoaded = true;

  var scriptEl =
    document.currentScript ||
    document.querySelector('script[data-widget-key]');

  if (!scriptEl) return;

  var widgetKey = (scriptEl.getAttribute('data-widget-key') || '').trim();
  if (!widgetKey) return;

  var scriptOrigin = window.location.origin;
  try {
    if (scriptEl.src) {
      scriptOrigin = new URL(scriptEl.src, window.location.href).origin;
    }
  } catch (e) {}

  var apiBase = (scriptEl.getAttribute('data-api-base') || scriptOrigin).replace(/\/+$/, '');
  var webBase = scriptOrigin.replace(/\/+$/, '');
  var assetOrigin = webBase || apiBase;

  function sanitizeColor(color) {
    if (typeof color === 'string' && /^#[0-9A-Fa-f]{6}$/.test(color.trim())) {
      return color.trim();
    }
    return '#111114';
  }

  function isSafeUrl(url) {
    if (typeof url !== 'string') return false;
    var trimmed = url.trim();
    return /^https?:\/\//i.test(trimmed) || trimmed.startsWith('/');
  }

  function el(tag, attrs, text) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'className') {
          node.className = attrs[k];
        } else if (k === 'type' || k === 'placeholder' || k === 'value' || k === 'href' || k === 'target' || k === 'rel' || k === 'ariaLabel') {
          if (k === 'ariaLabel') node.setAttribute('aria-label', attrs[k]);
          else node.setAttribute(k, attrs[k]);
        } else {
          node.setAttribute(k, attrs[k]);
        }
      });
    }
    if (typeof text === 'string') {
      node.textContent = text;
    }
    return node;
  }

  function mount() {
    if (!document.body) return;

    var host = document.createElement('div');
    host.id = 'emperornexus-widget-host';
    document.body.appendChild(host);

    var shadow = host.attachShadow({ mode: 'open' });

    var state = {
      isOpen: false,
      loadingConfig: true,
      configError: null,
      config: {
        brandTitle: 'EmperorNexus AI',
        organizationName: 'EmperorNexus',
        welcomeMessage: 'Hi! Ask a question, start a voice call, or request a callback on WhatsApp.',
        accentColor: '#111114',
        position: 'right',
        enableVoiceCall: true,
        enableAiChat: true,
        enableCallNow: true,
        defaultAgent: null
      },
      activeTab: 'chat',
      messages: [],
      sendingChat: false,
      lastFailedMessage: null,
      callNowSubmitting: false,
      callNowError: null,
      callNowResult: null,
      callNowPollTimer: null,
      popupBlockedUrl: null
    };

    var styleEl = document.createElement('style');
    shadow.appendChild(styleEl);

    var root = el('div', { className: 'enx-root' });
    shadow.appendChild(root);

    function updateStyles() {
      var accent = sanitizeColor(state.config.accentColor);
      var isLeft = state.config.position === 'left';
      styleEl.textContent =
        ':host{all:initial;font-family:"Plus Jakarta Sans",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;}' +
        '.enx-root{position:fixed;bottom:20px;' + (isLeft ? 'left:20px;' : 'right:20px;') + 'z-index:2147483000;color:#141311;font-size:13px;line-height:1.45;}' +
        '.enx-launcher{display:inline-flex;align-items:center;gap:9px;padding:9px 15px;border-radius:9999px;border:1px solid rgba(255,255,255,0.14);background:#111114;color:#FFFFFF;font-weight:600;font-size:13px;cursor:pointer;box-shadow:0 16px 36px -10px rgba(20,19,17,0.42);transition:transform 0.18s ease,box-shadow 0.18s ease;}' +
        '.enx-launcher:hover{transform:translateY(-2px);box-shadow:0 20px 44px -10px rgba(20,19,17,0.52);}' +
        '.enx-launcher-logo{height:20px;width:auto;object-fit:contain;display:block;}' +
        '.enx-logo{height:24px;width:auto;object-fit:contain;display:block;}' +
        '.enx-logo-fallback{width:22px;height:22px;border-radius:6px;background:' + accent + ';color:#FFFFFF;font-size:10px;font-weight:800;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;}' +
        '.enx-dot{width:8px;height:8px;border-radius:9999px;background:#10B981;display:inline-block;flex-shrink:0;}' +
        '.enx-panel{position:fixed;bottom:78px;' + (isLeft ? 'left:20px;' : 'right:20px;') + 'width:382px;max-width:calc(100vw - 24px);height:552px;max-height:calc(100vh - 104px);background:#FAF9F6;border:1px solid #DFD9CE;border-radius:24px;box-shadow:0 28px 72px -18px rgba(20,19,17,0.34);display:flex;flex-direction:column;overflow:hidden;}' +
        '.enx-panel.hidden{display:none;}' +
        '.enx-head{padding:14px 16px;background:#111114;border-bottom:1px solid rgba(255,255,255,0.08);display:flex;align-items:center;justify-content:space-between;gap:10px;}' +
        '.enx-title{font-weight:700;font-size:14px;color:#FFFFFF;}' +
        '.enx-sub{font-size:11px;color:#B8B4AC;margin-top:2px;}' +
        '.enx-close{background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.12);color:#E6E2DA;border-radius:9999px;width:28px;height:28px;cursor:pointer;font-size:14px;display:flex;align-items:center;justify-content:center;}' +
        '.enx-close:hover{background:rgba(255,255,255,0.16);color:#FFFFFF;}' +
        '.enx-tabs{display:flex;gap:4px;padding:8px 12px;background:#F5F4F0;border-bottom:1px solid #E4DFD5;}' +
        '.enx-tab{flex:1;padding:7px 10px;border-radius:9999px;border:1px solid transparent;background:transparent;color:#5E5952;font-size:11.5px;font-weight:600;cursor:pointer;transition:all 0.15s ease;}' +
        '.enx-tab:hover{color:#141311;}' +
        '.enx-tab.active{background:#111114;color:#FFFFFF;}' +
        '.enx-tab.wa-active{background:#0F766E;color:#FFFFFF;font-weight:700;}' +
        '.enx-body{flex:1;display:flex;flex-direction:column;overflow:hidden;padding:12px 14px;background:#FAF9F6;}' +
        '.enx-messages{flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:8px;padding-right:2px;}' +
        '.enx-msg{padding:10px 13px;border-radius:16px;max-width:88%;font-size:12.5px;word-break:break-word;}' +
        '.enx-msg.assistant{align-self:flex-start;background:#FFFFFF;border:1px solid #E4DFD5;color:#141311;box-shadow:0 1px 2px rgba(20,19,17,0.03);}' +
        '.enx-msg.user{align-self:flex-end;background:#111114;color:#FFFFFF;}' +
        '.enx-msg.error{align-self:flex-start;background:#FEF2F2;border:1px solid #FECACA;color:#B91C1C;}' +
        '.enx-attach{margin-top:8px;display:flex;flex-direction:column;gap:6px;}' +
        '.enx-attach a{color:#6D28D9;font-size:11.5px;font-weight:600;text-decoration:underline;}' +
        '.enx-attach img{width:100%;max-height:140px;object-fit:cover;border-radius:10px;border:1px solid #E4DFD5;}' +
        '.enx-chat-form{display:flex;gap:8px;padding-top:10px;border-top:1px solid #E4DFD5;margin-top:8px;}' +
        '.enx-input{width:100%;box-sizing:border-box;background:#FFFFFF;border:1px solid #D6D0C4;border-radius:12px;padding:9px 12px;color:#141311;font-size:12.5px;outline:none;}' +
        '.enx-input:focus{border-color:#141311;}' +
        '.enx-btn{padding:9px 15px;border-radius:9999px;border:none;background:#111114;color:#FFFFFF;font-size:12.5px;font-weight:600;cursor:pointer;white-space:nowrap;}' +
        '.enx-btn:hover{background:#6D28D9;}' +
        '.enx-btn:disabled{opacity:0.55;cursor:not-allowed;}' +
        '.enx-btn-wa{width:100%;padding:11px 16px;border-radius:9999px;border:none;background:#0F766E;color:#FFFFFF;font-size:12.5px;font-weight:700;cursor:pointer;}' +
        '.enx-btn-wa:hover{background:#0B5E58;}' +
        '.enx-btn-wa:disabled{opacity:0.55;cursor:not-allowed;}' +
        '.enx-btn-secondary{padding:7px 12px;border-radius:9999px;border:1px solid #D6D0C4;background:#FFFFFF;color:#141311;font-size:11.5px;font-weight:600;cursor:pointer;}' +
        '.enx-form-stack{display:flex;flex-direction:column;gap:10px;overflow-y:auto;}' +
        '.enx-label{display:block;font-size:11px;font-weight:600;color:#4B4742;margin-bottom:4px;}' +
        '.enx-card{padding:14px;border-radius:16px;background:#FFFFFF;border:1px solid #E4DFD5;display:flex;flex-direction:column;gap:8px;color:#141311;}' +
        '.enx-status-pill{display:inline-block;padding:3px 10px;border-radius:9999px;background:rgba(15,118,110,0.1);border:1px solid rgba(15,118,110,0.25);color:#0F766E;font-size:10.5px;font-weight:700;width:fit-content;}' +
        '.enx-foot{padding:8px 14px;background:#F5F4F0;border-top:1px solid #E4DFD5;font-size:10px;color:#736E66;text-align:center;}';
    }

    function getEnabledTabs() {
      var tabs = [];
      if (state.config.enableAiChat !== false) tabs.push({ id: 'chat', label: 'AI Chat' });
      if (state.config.enableCallNow !== false) tabs.push({ id: 'callnow', label: 'Call Now' });
      if (state.config.enableVoiceCall !== false) tabs.push({ id: 'voice', label: 'Voice' });
      if (tabs.length === 0) tabs.push({ id: 'chat', label: 'AI Chat' });
      return tabs;
    }

    function stopPolling() {
      if (state.callNowPollTimer) {
        clearInterval(state.callNowPollTimer);
        state.callNowPollTimer = null;
      }
    }

    function startPolling(requestId) {
      stopPolling();
      state.callNowPollTimer = setInterval(function () {
        fetch(
          apiBase + '/api/v1/widget/call-now/' + encodeURIComponent(requestId) + '?key=' + encodeURIComponent(widgetKey),
          {
            method: 'GET',
            headers: { 'X-Widget-Key': widgetKey }
          }
        )
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (json) {
            var data = json && json.data ? json.data : json;
            if (data && data.status) {
              state.callNowResult = Object.assign({}, state.callNowResult || {}, data);
              if (data.status !== 'PENDING_WHATSAPP_PERMISSION' && data.status !== 'CONFIRMED') {
                stopPolling();
              }
              render();
            }
          })
          .catch(function () {});
      }, 3500);
    }

    function sendChatMessage(messageText) {
      var clean = (messageText || '').trim();
      if (!clean || state.sendingChat) return;

      state.sendingChat = true;
      state.lastFailedMessage = null;
      state.messages.push({ role: 'user', content: clean });
      render();

      var history = state.messages
        .filter(function (m) { return m.role === 'user' || m.role === 'assistant'; })
        .slice(-11, -1)
        .map(function (m) { return { role: m.role, content: m.content }; });

      fetch(apiBase + '/api/v1/widget/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Widget-Key': widgetKey
        },
        body: JSON.stringify({
          message: clean,
          history: history
        })
      })
        .then(function (res) {
          return res.json().catch(function () { return {}; }).then(function (json) {
            if (!res.ok) {
              var msg = Array.isArray(json.message) ? json.message.join(', ') : (json.message || 'Chat request failed');
              throw new Error(msg);
            }
            return json && json.data ? json.data : json;
          });
        })
        .then(function (data) {
          state.messages.push({
            role: 'assistant',
            content: data.reply || 'Thanks for reaching out!',
            mediaAttachments: Array.isArray(data.mediaAttachments) ? data.mediaAttachments : []
          });
        })
        .catch(function (err) {
          state.lastFailedMessage = clean;
          state.messages.push({
            role: 'error',
            content: (err && err.message) || 'Could not reach the assistant right now.'
          });
        })
        .finally(function () {
          state.sendingChat = false;
          render();
        });
    }

    function createLogoNode(isLauncher) {
      var wrap = el('span', { style: 'display:inline-flex;align-items:center;gap:6px;' });
      var img = document.createElement('img');
      img.src = assetOrigin + '/logo.png';
      img.alt = 'EmperorNexus';
      img.className = isLauncher ? 'enx-launcher-logo' : 'enx-logo';
      img.addEventListener('error', function () {
        if (img.parentNode) {
          var badge = el('span', { className: 'enx-logo-fallback' }, 'EN');
          img.parentNode.replaceChild(badge, img);
        }
      });
      wrap.appendChild(img);
      return wrap;
    }

    function render() {
      updateStyles();
      while (root.firstChild) root.removeChild(root.firstChild);

      var launcher = el('button', {
        type: 'button',
        className: 'enx-launcher',
        ariaLabel: state.isOpen ? 'Close EmperorNexus Assistant' : 'Open EmperorNexus Assistant'
      });
      launcher.appendChild(el('span', { className: 'enx-dot' }));
      launcher.appendChild(createLogoNode(true));
      if (state.isOpen) {
        launcher.appendChild(document.createTextNode('Close'));
      }
      launcher.addEventListener('click', function () {
        state.isOpen = !state.isOpen;
        render();
      });

      var panel = el('div', {
        className: 'enx-panel' + (state.isOpen ? '' : ' hidden'),
        role: 'dialog',
        ariaLabel: state.config.brandTitle || 'EmperorNexus Assistant'
      });

      // Header
      var head = el('div', { className: 'enx-head' });
      var headLeft = el('div');
      headLeft.appendChild(createLogoNode(false));
      var subLabel =
        (state.config.brandTitle || 'EmperorNexus AI') +
        ' · ' +
        (state.config.defaultAgent && state.config.defaultAgent.name
          ? state.config.defaultAgent.name
          : state.config.organizationName || 'Live Assistant');
      headLeft.appendChild(el('div', { className: 'enx-sub' }, subLabel));
      var closeBtn = el('button', { type: 'button', className: 'enx-close', ariaLabel: 'Close panel' }, '×');
      closeBtn.addEventListener('click', function () {
        state.isOpen = false;
        render();
      });
      head.appendChild(headLeft);
      head.appendChild(closeBtn);
      panel.appendChild(head);

      // Tabs
      var tabs = getEnabledTabs();
      if (!tabs.some(function (t) { return t.id === state.activeTab; })) {
        state.activeTab = tabs[0].id;
      }
      var tabRow = el('div', { className: 'enx-tabs' });
      tabs.forEach(function (t) {
        var isCurrent = state.activeTab === t.id;
        var cls = 'enx-tab' + (isCurrent ? (t.id === 'callnow' ? ' wa-active' : ' active') : '');
        var btn = el('button', { type: 'button', className: cls }, t.label);
        btn.addEventListener('click', function () {
          state.activeTab = t.id;
          render();
        });
        tabRow.appendChild(btn);
      });
      panel.appendChild(tabRow);

      // Body
      var body = el('div', { className: 'enx-body' });

      if (state.configError) {
        var errCard = el('div', { className: 'enx-card' });
        errCard.appendChild(el('div', { className: 'enx-title' }, 'Widget Unavailable'));
        errCard.appendChild(el('div', { className: 'enx-sub' }, state.configError));
        body.appendChild(errCard);
      } else if (state.activeTab === 'chat') {
        var msgList = el('div', { className: 'enx-messages' });
        if (state.messages.length === 0) {
          msgList.appendChild(
            el('div', { className: 'enx-msg assistant' }, state.config.welcomeMessage || 'Hi! How can I help you today?')
          );
        }
        state.messages.forEach(function (m) {
          var bubble = el('div', { className: 'enx-msg ' + m.role }, m.content);
          if (Array.isArray(m.mediaAttachments) && m.mediaAttachments.length > 0) {
            var attachWrap = el('div', { className: 'enx-attach' });
            m.mediaAttachments.forEach(function (att) {
              if (!att || !isSafeUrl(att.mediaUrl)) return;
              if (att.mediaType === 'image') {
                var img = document.createElement('img');
                img.src = att.mediaUrl;
                img.alt = att.caption || 'EmperorNexus asset';
                attachWrap.appendChild(img);
              }
              var link = el('a', {
                href: att.mediaUrl,
                target: '_blank',
                rel: 'noopener noreferrer'
              }, att.caption || att.filename || 'Open attachment');
              attachWrap.appendChild(link);
            });
            bubble.appendChild(attachWrap);
          }
          if (m.role === 'error' && state.lastFailedMessage) {
            var retryBtn = el('button', { type: 'button', className: 'enx-btn-secondary', style: 'margin-top:6px;' }, 'Retry');
            retryBtn.addEventListener('click', function () {
              var retryText = state.lastFailedMessage;
              state.messages = state.messages.filter(function (x) { return x.role !== 'error'; });
              sendChatMessage(retryText);
            });
            bubble.appendChild(retryBtn);
          }
          msgList.appendChild(bubble);
        });
        if (state.sendingChat) {
          msgList.appendChild(el('div', { className: 'enx-msg assistant' }, 'Thinking...'));
        }
        body.appendChild(msgList);

        var chatForm = el('form', { className: 'enx-chat-form' });
        var chatInput = el('input', {
          type: 'text',
          className: 'enx-input',
          placeholder: 'Ask a question...'
        });
        var sendBtn = el('button', { type: 'submit', className: 'enx-btn' }, 'Send');
        if (state.sendingChat) sendBtn.disabled = true;

        chatForm.addEventListener('submit', function (e) {
          e.preventDefault();
          var val = chatInput.value;
          if (!val || !val.trim()) return;
          chatInput.value = '';
          sendChatMessage(val);
        });

        chatForm.appendChild(chatInput);
        chatForm.appendChild(sendBtn);
        body.appendChild(chatForm);

        setTimeout(function () {
          msgList.scrollTop = msgList.scrollHeight;
        }, 10);
      } else if (state.activeTab === 'callnow') {
        var stack = el('div', { className: 'enx-form-stack' });
        if (state.callNowResult) {
          var resCard = el('div', { className: 'enx-card' });
          var statusText = state.callNowResult.status || 'PENDING_WHATSAPP_PERMISSION';
          resCard.appendChild(el('span', { className: 'enx-status-pill' }, statusText.replace(/_/g, ' ')));
          var infoText =
            statusText === 'CALL_INITIATED'
              ? 'Your AI voice call has been started! Please answer your WhatsApp or phone.'
              : statusText === 'DECLINED'
              ? 'Callback declined on WhatsApp. No call will be placed.'
              : statusText === 'EXPIRED'
              ? 'The 30-minute confirmation window expired. Submit a fresh request anytime.'
              : statusText === 'CALL_FAILED'
              ? 'We could not connect the voice call right now. Please try again shortly.'
              : state.callNowResult.message || 'Hi sent on WhatsApp! Reply YES on WhatsApp to start your AI voice call.';
          resCard.appendChild(el('div', { style: 'font-size:12.5px;color:#141311;line-height:1.5;' }, infoText));
          var resetBtn = el('button', { type: 'button', className: 'enx-btn-secondary' }, 'Request Another Callback');
          resetBtn.addEventListener('click', function () {
            stopPolling();
            state.callNowResult = null;
            state.callNowError = null;
            render();
          });
          resCard.appendChild(resetBtn);
          stack.appendChild(resCard);
        } else {
          var form = el('form', { className: 'enx-form-stack' });
          form.appendChild(
            el('div', { className: 'enx-sub', style: 'color:#4B4742;font-size:12px;' },
              'Enter your number to receive a WhatsApp "Hi" asking permission. Your AI voice call starts only after you reply YES.')
          );

          var nameGroup = el('div');
          nameGroup.appendChild(el('label', { className: 'enx-label' }, 'Your Name *'));
          var nameInput = el('input', { type: 'text', className: 'enx-input', placeholder: 'e.g. Aarav Patel' });
          nameGroup.appendChild(nameInput);
          form.appendChild(nameGroup);

          var phoneGroup = el('div');
          phoneGroup.appendChild(el('label', { className: 'enx-label' }, 'WhatsApp / Mobile Number *'));
          var phoneInput = el('input', { type: 'tel', className: 'enx-input', placeholder: '+91 98250 11001' });
          phoneGroup.appendChild(phoneInput);
          form.appendChild(phoneGroup);

          var topicGroup = el('div');
          topicGroup.appendChild(el('label', { className: 'enx-label' }, 'Topic (Optional)'));
          var topicInput = el('input', { type: 'text', className: 'enx-input', placeholder: 'Pricing, product demo, or setup' });
          topicGroup.appendChild(topicInput);
          form.appendChild(topicGroup);

          if (state.callNowError) {
            form.appendChild(el('div', { className: 'enx-msg error', style: 'max-width:100%;' }, state.callNowError));
          }

          var submitCallBtn = el('button', { type: 'submit', className: 'enx-btn-wa' },
            state.callNowSubmitting ? 'Sending WhatsApp Hi...' : 'Call Me Now (WhatsApp Permission)');
          if (state.callNowSubmitting) submitCallBtn.disabled = true;

          form.addEventListener('submit', function (e) {
            e.preventDefault();
            var nm = nameInput.value.trim();
            var ph = phoneInput.value.trim();
            var tp = topicInput.value.trim();
            if (nm.length < 2) {
              state.callNowError = 'Please enter your name.';
              render();
              return;
            }
            if (ph.replace(/\D/g, '').length < 10) {
              state.callNowError = 'Please enter a valid mobile number.';
              render();
              return;
            }
            state.callNowSubmitting = true;
            state.callNowError = null;
            render();

            fetch(apiBase + '/api/v1/widget/call-now', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'X-Widget-Key': widgetKey
              },
              body: JSON.stringify({
                name: nm,
                phone: ph,
                topic: tp || undefined,
                preferredChannel: 'WHATSAPP',
                idempotencyKey: 'enx-w-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8)
              })
            })
              .then(function (res) {
                return res.json().catch(function () { return {}; }).then(function (json) {
                  if (!res.ok) {
                    var msg = Array.isArray(json.message) ? json.message.join(', ') : (json.message || 'Unable to send Call Now request');
                    throw new Error(msg);
                  }
                  return json && json.data ? json.data : json;
                });
              })
              .then(function (data) {
                state.callNowResult = data;
                if (data && data.requestId) {
                  startPolling(data.requestId);
                }
              })
              .catch(function (err) {
                state.callNowError = (err && err.message) || 'Failed to request callback.';
              })
              .finally(function () {
                state.callNowSubmitting = false;
                render();
              });
          });

          form.appendChild(submitCallBtn);
          stack.appendChild(form);
        }
        body.appendChild(stack);
      } else if (state.activeTab === 'voice') {
        var voiceCard = el('div', { className: 'enx-card', style: 'margin:auto 0;' });
        voiceCard.appendChild(el('div', { style: 'font-weight:700;font-size:14px;color:#141311;' }, 'Live AI Voice Call'));
        voiceCard.appendChild(
          el('div', { className: 'enx-sub', style: 'color:#4B4742;font-size:12px;' },
            'Speak directly with ' + subLabel + ' in a secure voice window.')
        );
        var voiceUrl =
          webBase +
          '/embed/voice?widgetKey=' +
          encodeURIComponent(widgetKey) +
          '&apiBase=' +
          encodeURIComponent(apiBase);

        var startVoiceBtn = el('button', { type: 'button', className: 'enx-btn' }, 'Start Live Voice Call');
        startVoiceBtn.addEventListener('click', function () {
          var popup = window.open(voiceUrl, 'emperornexus-voice', 'width=420,height=640,noopener');
          if (!popup) {
            state.popupBlockedUrl = voiceUrl;
            render();
          }
        });
        voiceCard.appendChild(startVoiceBtn);

        if (state.popupBlockedUrl) {
          var fallbackLink = el('a', {
            href: state.popupBlockedUrl,
            target: '_blank',
            rel: 'noopener noreferrer',
            style: 'color:#6D28D9;font-size:12px;font-weight:600;text-decoration:underline;'
          }, 'Popup blocked — click here to open voice call');
          voiceCard.appendChild(fallbackLink);
        }
        body.appendChild(voiceCard);
      }

      panel.appendChild(body);
      panel.appendChild(el('div', { className: 'enx-foot' }, 'Powered by EmperorNexus · emperornexus.com'));

      root.appendChild(panel);
      root.appendChild(launcher);
    }

    render();

    fetch(apiBase + '/api/v1/widget/config?key=' + encodeURIComponent(widgetKey), {
      method: 'GET',
      headers: { 'X-Widget-Key': widgetKey }
    })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (json) {
          if (!res.ok) {
            var msg = Array.isArray(json.message) ? json.message.join(', ') : (json.message || 'Widget access denied');
            throw new Error(msg);
          }
          return json && json.data ? json.data : json;
        });
      })
      .then(function (cfg) {
        state.config = Object.assign({}, state.config, cfg);
        state.loadingConfig = false;
        state.configError = null;
        render();
      })
      .catch(function (err) {
        state.loadingConfig = false;
        state.configError = (err && err.message) || 'Could not load widget configuration.';
        render();
      });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    mount();
  }
})();
