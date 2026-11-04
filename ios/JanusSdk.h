#import <JanusSdkReactNativeSpec/JanusSdkReactNativeSpec.h>
#import <React/RCTEventEmitter.h>

// RCTEventEmitter supplies addListener/removeListeners and counts JS listeners.
@interface JanusSdk : RCTEventEmitter <NativeJanusSdkSpec>

@end
