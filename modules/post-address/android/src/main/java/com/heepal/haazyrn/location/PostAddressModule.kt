package com.heepal.haazyrn.location

import android.location.Address
import android.location.Geocoder
import android.os.Build
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.Locale
import kotlin.coroutines.resume
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext

class PostAddressModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PostAddress")

    AsyncFunction("reverseGeocodeAsync") Coroutine { latitude: Double, longitude: Double ->
      val context = appContext.reactContext ?: return@Coroutine null
      if (!Geocoder.isPresent()) return@Coroutine null

      val address = getAddress(Geocoder(context, Locale.KOREA), latitude, longitude)
        ?: return@Coroutine null

      mapOf(
        "region" to address.adminArea,
        "city" to address.locality,
        "subregion" to address.subAdminArea,
        "district" to address.subLocality,
        "street" to address.thoroughfare,
        "streetNumber" to address.subThoroughfare,
        "name" to address.featureName,
        "formattedAddress" to address.getAddressLine(0)
      ).filterValues { it != null }
    }
  }

  private suspend fun getAddress(geocoder: Geocoder, latitude: Double, longitude: Double): Address? {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      return suspendCancellableCoroutine { continuation ->
        geocoder.getFromLocation(latitude, longitude, 1, object : Geocoder.GeocodeListener {
          override fun onGeocode(addresses: MutableList<Address>) {
            continuation.resume(addresses.firstOrNull())
          }

          override fun onError(errorMessage: String?) {
            continuation.resume(null)
          }
        })
      }
    }

    return withContext(Dispatchers.IO) {
      @Suppress("DEPRECATION")
      geocoder.getFromLocation(latitude, longitude, 1)?.firstOrNull()
    }
  }
}
