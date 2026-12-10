package com.heepal.haazyrn.glass

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class LiquidGlassBackdropModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("HaazyLiquidGlassBackdrop")

    View(LiquidGlassBackdropView::class) {
      Prop("cornerRadius") { view: LiquidGlassBackdropView, cornerRadius: Float ->
        view.cornerRadius = cornerRadius
      }
      Prop("refreshKey") { view: LiquidGlassBackdropView, refreshKey: String ->
        view.refreshKey = refreshKey
      }
      Prop("glassOpacity") { view: LiquidGlassBackdropView, glassOpacity: Float ->
        view.glassOpacity = glassOpacity.coerceIn(0f, 1f)
      }
      Prop("tintOpacity") { view: LiquidGlassBackdropView, tintOpacity: Float ->
        view.tintOpacity = tintOpacity.coerceIn(0f, 1f)
      }
      Prop("blurRadius") { view: LiquidGlassBackdropView, blurRadius: Float ->
        view.blurRadius = blurRadius.coerceAtLeast(0f)
      }
      Prop("lensSize") { view: LiquidGlassBackdropView, lensSize: Float ->
        view.lensSize = lensSize.coerceAtLeast(0f)
      }
      Prop("lensDepth") { view: LiquidGlassBackdropView, lensDepth: Float ->
        view.lensDepth = lensDepth.coerceAtLeast(0f)
      }
    }
  }
}
