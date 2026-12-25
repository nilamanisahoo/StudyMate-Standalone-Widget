import { StrictMode, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import ChatWidget from '../components/ChatWidget.jsx';
import widgetCss from './widget.css?inline';

const HOST_ID = 'studymate-widget-root';
const CONTAINER_ID = 'studymate-widget-container';
const PROPERTIES_STYLE_ID = 'studymate-widget-properties';

// Read document.currentScript synchronously at script evaluation time
// (it becomes null inside asynchronous callbacks like DOMContentLoaded).
const currentScript =
  typeof document !== 'undefined' ? document.currentScript : null;

const scriptConfig = {
  apiUrl: currentScript?.getAttribute('data-api-url')?.trim() || '',
  widgetKey: currentScript?.getAttribute('data-widget-key')?.trim() || '',
};

let activeRoot = null;
let activeHost = null;

function registerTailwindProperties(cssText) {
  if (typeof document === 'undefined' || !document.head) return;
  if (document.getElementById(PROPERTIES_STYLE_ID)) return;

  // Browsers ignore @property rules inside Shadow DOM; register them on
  // document.head so Tailwind v4 borders, gradients, rings, and shadows work.
  const propertyRules = cssText.match(/@property\s+--[\w-]+\s*\{[^}]*\}/g);
  if (!propertyRules || propertyRules.length === 0) return;

  const propertiesStyle = document.createElement('style');
  propertiesStyle.id = PROPERTIES_STYLE_ID;
  propertiesStyle.textContent = propertyRules.join('\n');
  document.head.appendChild(propertiesStyle);
}

function resolveConfig(options) {
  const override =
    options && typeof options === 'object' && !(options instanceof Event)
      ? options
      : {};

  return {
    apiUrl:
      typeof override.apiUrl === 'string'
        ? override.apiUrl.trim()
        : scriptConfig.apiUrl,
    widgetKey:
      typeof override.widgetKey === 'string'
        ? override.widgetKey.trim()
        : scriptConfig.widgetKey,
  };
}

function mountWidget(options) {
  if (typeof document === 'undefined') return;
  if (document.getElementById(HOST_ID)) return;
  if (!document.body) return;

  const config = resolveConfig(options);

  registerTailwindProperties(widgetCss);

  const host = document.createElement('div');
  host.id = HOST_ID;
  host.style.position = 'fixed';
  host.style.inset = '0';
  host.style.zIndex = '2147483647';
  host.style.pointerEvents = 'none';

  const shadowRoot = host.attachShadow({ mode: 'open' });

  const styleElement = document.createElement('style');
  styleElement.textContent = widgetCss;
  shadowRoot.appendChild(styleElement);

  const container = document.createElement('div');
  container.id = CONTAINER_ID;
  shadowRoot.appendChild(container);

  document.body.appendChild(host);

  const root = createRoot(container);
  root.render(
    createElement(
      StrictMode,
      null,
      createElement(ChatWidget, {
        apiUrl: config.apiUrl,
        widgetKey: config.widgetKey,
      })
    )
  );

  activeHost = host;
  activeRoot = root;
}

function unmountWidget() {
  if (activeRoot) {
    activeRoot.unmount();
    activeRoot = null;
  }

  if (activeHost) {
    activeHost.remove();
    activeHost = null;
  } else {
    const existingHost = document.getElementById(HOST_ID);
    if (existingHost) {
      existingHost.remove();
    }
  }
}

if (typeof window !== 'undefined') {
  window.StudyMateWidget = {
    mount: mountWidget,
    unmount: unmountWidget,
  };
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener(
      'DOMContentLoaded',
      () => mountWidget(scriptConfig),
      { once: true }
    );
  } else {
    mountWidget(scriptConfig);
  }
}
