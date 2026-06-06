
Pod::Spec.new do |s|
  s.name             = 'ElaraCapacitorElectrumTcp'
  s.version          = '0.0.1'
  s.summary          = 'Capacitor plugin for TCP/TLS Electrum connections (BTC + ITC)'
  s.homepage         = 'https://github.com/Eth-Interchained/elara-ios'
  s.license          = { :type => 'MIT' }
  s.author           = { 'Elara' => 'dev@interchained.org' }
  s.source           = { :git => '.', :tag => s.version.to_s }
  s.ios.deployment_target = '13.0'
  s.source_files     = 'ios/Plugin/**/*.swift'
  s.dependency 'Capacitor'
  s.swift_version    = '5.1'
  s.frameworks       = 'Network'
end
