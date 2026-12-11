import CoreLocation
import ExpoModulesCore
import Foundation

public class PostAddressModule: Module {
  public func definition() -> ModuleDefinition {
    Name("PostAddress")

    AsyncFunction("reverseGeocodeAsync") { (latitude: Double, longitude: Double) async throws -> [String: String]? in
      let location = CLLocation(latitude: latitude, longitude: longitude)
      let geocoder = CLGeocoder()
      let placemarks = try await geocoder.reverseGeocodeLocation(location, preferredLocale: Locale(identifier: "ko-KR"))
      guard let address = placemarks.first else { return nil }

      return [
        "region": address.administrativeArea,
        "city": address.locality,
        "subregion": address.subAdministrativeArea,
        "district": address.subLocality,
        "street": address.thoroughfare,
        "streetNumber": address.subThoroughfare,
        "name": address.name
      ].compactMapValues { $0 }
    }
  }
}
