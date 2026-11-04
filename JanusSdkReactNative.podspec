require "json"

package = JSON.parse(File.read(File.join(__dir__, "package.json")))

Pod::Spec.new do |s|
  s.name         = "JanusSdkReactNative"
  s.version      = package["version"]
  s.summary      = package["description"]
  s.homepage     = package["homepage"]
  s.license      = { :type => "Commercial", :file => "LICENSE" }
  s.authors      = package["author"]

  s.platforms    = { :ios => "15.1" }
  s.source       = { :git => "https://github.com/ethyca/janus-sdk-react-native.git", :tag => "#{s.version}" }

  s.source_files = "ios/**/*.{h,m,mm,swift}"
  s.private_header_files = "ios/**/*.h"
  s.resource_bundles = { "JanusSdkReactNativePrivacy" => ["ios/PrivacyInfo.xcprivacy"] }

  # JanusSDK isn't on CocoaPods trunk, so the consuming app's Podfile must point at its published podspec.
  # Move to Swift Package Manager once React Native's SPM support is usable.
  s.dependency "JanusSDK", package["janusNative"]["ios"]

  install_modules_dependencies(s)
end
