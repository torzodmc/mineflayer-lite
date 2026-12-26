import { pathToFileURL } from 'node:url'
import { probeRequire, packageEnvironment } from './common.mjs'

const importFromProbe = async name => import(pathToFileURL(probeRequire.resolve(name)).href)

const output = { environment: packageEnvironment(), checks: [] }
const record = (name, value) => {
  output.checks.push({ name, value })
  console.log(`${name} ${JSON.stringify(value)}`)
}
console.log(`PROXY_PROBE_ENVIRONMENT ${JSON.stringify(output.environment)}`)

const proxyAgentModule = await importFromProbe('proxy-agent')
const { ProxyAgent, proxies } = proxyAgentModule
record('proxy-agent-supported-protocols', Object.fromEntries(Object.entries(proxies).map(([key, value]) => [key, value.length])))

const requiredProxyAgent = probeRequire('proxy-agent')
record('require-proxy-agent-v8-shape', {
  typeof: typeof requiredProxyAgent,
  keys: Object.keys(requiredProxyAgent),
  hasNamedProxyAgent: typeof requiredProxyAgent.ProxyAgent === 'function'
})
try {
  // This is the construction style in NMP's example, whose own manifest requests ^3.1.1.
  const LegacyConstructor = requiredProxyAgent
  new LegacyConstructor({ protocol: 'socks5:', host: '127.0.0.1', port: 1080 })
  record('nmp-legacy-constructor-with-v8', { status: 'unexpected-pass' })
} catch (error) {
  record('nmp-legacy-constructor-with-v8', { status: 'failed-as-version-mismatch-evidence', name: error.name, message: error.message })
}

const { SocksProxyAgent } = await importFromProbe('socks-proxy-agent')
for (const scheme of ['socks', 'socks4', 'socks4a', 'socks5', 'socks5h']) {
  const agent = new SocksProxyAgent(`${scheme}://user%40name:pass%40word@127.0.0.1:1080`)
  record(`uri-${scheme}`, {
    shouldLookup: agent.shouldLookup,
    proxy: { host: agent.proxy.host, port: agent.proxy.port, type: agent.proxy.type },
    decodedUserId: agent.proxy.userId,
    decodedPassword: agent.proxy.password
  })
  agent.destroy()
}
for (const scheme of ['http', 'https']) {
  const uri = `${scheme}://user%40name:pass%40word@127.0.0.1:8080`
  const agent = new ProxyAgent({ getProxyForUrl: () => uri })
  record(`proxy-agent-routing-${scheme}`, {
    getProxyForUrl: await agent.getProxyForUrl('https://example.invalid/', {}),
    cacheAgentsBeforeRequest: agent.cache.size,
    note: 'No request was sent; source audit establishes Basic userinfo handling and CONNECT behavior'
  })
  agent.destroy()
}
console.log(`PROXY_PROBE_COMPLETE ${JSON.stringify({ status: 'pass', externalNetwork: false })}`)
