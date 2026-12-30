#import "JanusSdk.h"

#import <React/RCTUtils.h>

#if __has_include(<JanusSdkReactNative/JanusSdkReactNative-Swift.h>)
#import <JanusSdkReactNative/JanusSdkReactNative-Swift.h>
#else
#import "JanusSdkReactNative-Swift.h"
#endif

@implementation JanusSdk {
  JanusSdkImpl *_impl;
}

- (instancetype)init
{
  if (self = [super init]) {
    _impl = [JanusSdkImpl new];
  }
  return self;
}

RCT_EXPORT_MODULE(JanusSdk)

// The Janus SDK reads and writes its state from the main thread, and showExperience
// presents UI, so every call runs there.
- (dispatch_queue_t)methodQueue
{
  return dispatch_get_main_queue();
}

- (NSArray<NSString *> *)supportedEvents
{
  return @[ @"JanusEvent", @"JanusLog" ];
}

// Called when the first JS listener is added, so nothing crosses the bridge without one.
- (void)startObserving
{
  __weak JanusSdk *weakSelf = self;
  [_impl startEventsWithEmit:^(NSDictionary<NSString *, id> *body) {
    [weakSelf sendEventWithName:@"JanusEvent" body:body];
  }];
}

- (void)stopObserving
{
  [_impl stopEvents];
}

// A reload invalidates the module, so the old instance stops forwarding events and logs.
- (void)invalidate
{
  [_impl stopEvents];
  [_impl setLoggerEnabled:NO emit:^(NSDictionary<NSString *, id> *body){}];
  [super invalidate];
}

- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
    (const facebook::react::ObjCTurboModule::InitParams &)params
{
  return std::make_shared<facebook::react::NativeJanusSdkSpecJSI>(params);
}

static void (^rejecter(RCTPromiseRejectBlock reject))(NSString *, NSString *, NSError *)
{
  return ^(NSString *code, NSString *message, NSError *error) {
    reject(code, message, error);
  };
}

- (void)initialize:(JS::NativeJanusSdk::NativeJanusConfiguration &)config
           resolve:(RCTPromiseResolveBlock)resolve
            reject:(RCTPromiseRejectBlock)reject
{
  NSMutableArray<NSString *> *disabledNotices = nil;
  if (const auto keys = config.disabledNotices()) {
    disabledNotices = [NSMutableArray new];
    for (NSString *key : *keys) {
      [disabledNotices addObject:key];
    }
  }
  [_impl initializeWithApiHost:config.apiHost() ?: @""
             privacyCenterHost:config.privacyCenterHost() ?: @""
                    propertyId:config.propertyId() ?: @""
                    ipLocation:config.ipLocation()
                        region:config.region() ?: @""
                   fidesEvents:config.fidesEvents()
            autoShowExperience:config.autoShowExperience()
    saveUserPreferencesToFides:config.saveUserPreferencesToFides()
      saveNoticesServedToFides:config.saveNoticesServedToFides()
               consentFlagType:config.consentFlagType() ?: @""
  consentNonApplicableFlagMode:config.consentNonApplicableFlagMode() ?: @""
                     enableAtt:config.enableAtt()
              enableBannerMode:config.enableBannerMode()
               enableAgeSignal:config.enableAgeSignal()
                    ageBracket:config.ageBracket()
                   consentSync:config.consentSync()
               disabledNotices:disabledNotices
                       resolve:resolve
                        reject:rejecter(reject)];
}

- (void)showExperience:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  // The topmost presented controller, so the experience shows over a React Native Modal too.
  [_impl showExperienceFrom:RCTPresentedViewController() resolve:resolve reject:rejecter(reject)];
}

- (void)getConsent:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [_impl getConsentWithResolve:resolve];
}

- (void)getInternalConsent:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [_impl getInternalConsentWithResolve:resolve];
}

- (void)getConsentMetadata:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [_impl getConsentMetadataWithResolve:resolve];
}

- (void)getFidesString:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [_impl getFidesStringWithResolve:resolve];
}

- (void)getWebViewConsent:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [_impl getWebViewConsentWithResolve:resolve];
}

- (void)writeWebViewCookie:(NSString *)url
                      name:(NSString *)name
                     value:(NSString *)value
                   resolve:(RCTPromiseResolveBlock)resolve
                    reject:(RCTPromiseRejectBlock)reject
{
  [_impl writeWebViewCookieWithResolve:resolve];
}

- (void)clearWebViewCookie:(NSString *)url
                      name:(NSString *)name
                   resolve:(RCTPromiseResolveBlock)resolve
                    reject:(RCTPromiseRejectBlock)reject
{
  [_impl clearWebViewCookieWithResolve:resolve];
}

- (void)hasExperience:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [_impl hasExperienceWithResolve:resolve];
}

- (void)shouldShowExperience:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [_impl shouldShowExperienceWithResolve:resolve];
}

- (void)getCurrentExperience:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [_impl getCurrentExperienceWithResolve:resolve];
}

- (void)isTCFExperience:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [_impl isTCFExperienceWithResolve:resolve];
}

- (void)getRegion:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [_impl getRegionWithResolve:resolve];
}

- (void)getIABTCFValues:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [_impl getIABTCFValuesWithResolve:resolve];
}

- (void)getIABGPPValues:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [_impl getIABGPPValuesWithResolve:resolve];
}

- (void)getUSPrivacyString:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [_impl getUSPrivacyStringWithResolve:resolve];
}

- (void)clearConsent:(BOOL)clearMetadata
             resolve:(RCTPromiseResolveBlock)resolve
              reject:(RCTPromiseRejectBlock)reject
{
  [_impl clearConsentWithClearMetadata:clearMetadata resolve:resolve];
}

- (void)setConsent:(NSDictionary *)values
       fidesString:(NSString *_Nullable)fidesString
     consentMethod:(NSString *_Nullable)consentMethod
       saveToFides:(BOOL)saveToFides
           resolve:(RCTPromiseResolveBlock)resolve
            reject:(RCTPromiseRejectBlock)reject
{
  [_impl setConsentWithValues:values ?: @{}
                  fidesString:fidesString
                consentMethod:consentMethod
                  saveToFides:saveToFides
                      resolve:resolve
                       reject:rejecter(reject)];
}

- (void)applyConsentString:(NSString *)fidesString
                   resolve:(RCTPromiseResolveBlock)resolve
                    reject:(RCTPromiseRejectBlock)reject
{
  [_impl applyConsentString:fidesString resolve:resolve];
}

- (void)setExternalId:(NSString *_Nullable)externalId
          fidesString:(NSString *_Nullable)fidesString
              resolve:(RCTPromiseResolveBlock)resolve
               reject:(RCTPromiseRejectBlock)reject
{
  [_impl setExternalId:externalId fidesString:fidesString resolve:resolve];
}

- (void)clearIdentity:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [_impl clearIdentityWithResolve:resolve];
}

- (void)setAgeSignal:(NSString *)ageBracket
             resolve:(RCTPromiseResolveBlock)resolve
              reject:(RCTPromiseRejectBlock)reject
{
  [_impl setAgeSignal:ageBracket resolve:resolve reject:rejecter(reject)];
}

- (void)setDisabledNotices:(NSArray *)noticeKeys
                   resolve:(RCTPromiseResolveBlock)resolve
                    reject:(RCTPromiseRejectBlock)reject
{
  [_impl setDisabledNotices:noticeKeys resolve:resolve];
}

- (void)getLocationByIPAddress:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [_impl getLocationByIPAddressWithResolve:resolve reject:rejecter(reject)];
}

// JS subscribes to JanusLog before enabling this, so RCTEventEmitter has a listener.
- (void)setLoggerEnabled:(BOOL)enabled
                 resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject
{
  __weak JanusSdk *weakSelf = self;
  [_impl setLoggerEnabled:enabled
                     emit:^(NSDictionary<NSString *, id> *body) {
                       [weakSelf sendEventWithName:@"JanusLog" body:body];
                     }];
  resolve(nil);
}

@end
