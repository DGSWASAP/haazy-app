Pod::Spec.new do |s|
  s.name = 'PostAddress'
  s.version = '1.0.0'
  s.summary = 'Korean reverse geocoding for Haazy posts'
  s.homepage = 'https://github.com/DGSWASAP/haazy-app'
  s.license = { :type => 'Unspecified' }
  s.author = 'Haazy'
  s.platforms = { :ios => '16.4' }
  s.source = { :git => 'https://github.com/DGSWASAP/haazy-app.git' }
  s.source_files = '**/*.swift'
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
end
