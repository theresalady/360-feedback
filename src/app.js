/* global React, ReactDOM */
'use strict';

const { createElement: element, Fragment, useEffect, useState } = React;
const pages = new Set([
  'Login', 'Main', 'Assignments', 'EmployeeHome', 'Employees',
  'Monitoring', 'Questionnaire', 'QuestionnaireAdmin', 'Results',
]);

const propertyNames = Object.fromEntries([
  'autoComplete', 'autoFocus', 'className', 'colSpan', 'crossOrigin',
  'defaultValue', 'fillOpacity', 'fillRule', 'clipRule', 'fontFamily', 'fontSize',
  'fontWeight', 'htmlFor', 'maxLength', 'readOnly', 'rowSpan', 'strokeDasharray',
  'strokeLinecap', 'strokeLinejoin', 'strokeWidth', 'tabIndex', 'textAnchor',
  'dominantBaseline', 'viewBox', 'onClick', 'onChange', 'onSubmit', 'onInput',
].map(name => [name.toLowerCase(), name]));
Object.assign(propertyNames, { class: 'className', for: 'htmlFor' });

const booleanAttributes = new Set(['autoFocus', 'disabled', 'hidden', 'multiple', 'readOnly', 'required', 'checked']);

function resolveBinding(expression, values) {
  if (expression === 'true') return true;
  if (expression === 'false') return false;
  return expression.split('.').reduce((value, field) => (
    value != null && Object.hasOwn(value, field) ? value[field] : undefined
  ), values);
}

function interpolate(source, values) {
  const exact = source.match(/^\{\{\s*([\w.]+)\s*\}\}$/);
  if (exact) return resolveBinding(exact[1], values);
  return source.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, path) => resolveBinding(path, values) ?? '');
}

function reactStyles(css) {
  const declaration = document.createElement('span').style;
  declaration.cssText = css;
  return Object.fromEntries(Array.from(declaration, name => {
    const property = name.startsWith('--') ? name : name.replace(/^-ms-/, 'ms-').replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
    return [property, declaration.getPropertyValue(name)];
  }));
}

function renderChildren(node, values) {
  return Array.from(node.childNodes, (child, index) => renderNode(child, values, index));
}

function renderNode(node, values, key) {
  if (node.nodeType === Node.TEXT_NODE) return interpolate(node.textContent, values);
  if (node.nodeType !== Node.ELEMENT_NODE) return null;

  const tag = node.localName;
  if (tag === 'sc-if') {
    return interpolate(node.getAttribute('value'), values)
      ? element(Fragment, { key }, renderChildren(node, values)) : null;
  }
  if (tag === 'sc-for') {
    const items = interpolate(node.getAttribute('list'), values);
    const alias = node.getAttribute('as');
    return element(Fragment, { key }, (items || []).map((item, index) =>
      element(Fragment, { key: item?.id ?? index }, renderChildren(node, { ...values, [alias]: item }))));
  }
  if (tag === 'helmet') return null;

  const props = { key };
  for (const { name, value } of node.attributes) {
    const lowerName = name.toLowerCase();
    const property = propertyNames[lowerName.replaceAll('-', '')] ?? name;
    const bound = interpolate(value, values);
    if (lowerName.startsWith('on') && typeof bound !== 'function') continue;
    if (name === 'style') props.style = reactStyles(bound ?? '');
    else if (name === 'href' && /^(?:\.\/)?\w+\.dc\.html$/.test(bound)) {
      props.href = '#' + bound.replace(/^\.\//, '').replace('.dc.html', '');
    } else if (booleanAttributes.has(property)) {
      props[property] = typeof bound === 'boolean' ? bound : bound !== undefined;
    } else props[property] = bound;
  }

  const children = renderChildren(node, values);
  if (tag === 'textarea' || children.length === 0) return element(tag, props);
  return element(tag, props, children);
}

function currentPage() {
  const route = window.location.hash.slice(1);
  return pages.has(route) ? route : 'Login';
}

function MockupPage({ source }) {
  const [state, setState] = useState({});
  const logic = new source.Logic();
  logic.state = state;
  logic.setState = patch => setState(previous => ({ ...previous, ...patch }));

  useEffect(() => {
    document.title = source.title;
    const styles = Array.from(source.template.querySelectorAll('helmet style, helmet link'), node => document.importNode(node, true));
    document.head.append(...styles);
    return () => styles.forEach(node => node.remove());
  }, [source]);

  return element(Fragment, null, renderChildren(source.template, logic.renderVals()));
}

function App() {
  const [page, setPage] = useState(currentPage);
  const [loaded, setLoaded] = useState(null);

  useEffect(() => {
    const onHashChange = () => setPage(currentPage());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    async function loadPage() {
      try {
        const response = await fetch('./mockup/' + page + '.dc.html', { signal: controller.signal });
        if (!response.ok) throw new Error('Unable to load ' + page + ' (' + response.status + ').');
        const documentSource = new DOMParser().parseFromString(await response.text(), 'text/html');
        const template = documentSource.querySelector('x-dc');
        const script = documentSource.querySelector('script[data-dc-script]');
        if (!template || !script) throw new Error('This page is missing its mockup source.');

        // Only evaluate logic from the fixed list of local mockup files.
        const Logic = new Function('DCLogic', script.textContent + '\nreturn Component;')(class {});
        if (!controller.signal.aborted) setLoaded({ page, source: { template, Logic, title: documentSource.title } });
      } catch (error) {
        if (!controller.signal.aborted) setLoaded({ page, error: error.message });
      }
    }
    loadPage();
    return () => controller.abort();
  }, [page]);

  if (loaded?.page !== page) return element('p', { role: 'status' }, 'Loading Orbit360…');
  if (loaded.error) return element('p', { role: 'alert' }, loaded.error);
  return element(MockupPage, { key: page, source: loaded.source });
}

ReactDOM.createRoot(document.getElementById('root')).render(element(App));

