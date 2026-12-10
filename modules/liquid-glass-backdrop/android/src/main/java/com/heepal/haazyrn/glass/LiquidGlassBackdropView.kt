package com.heepal.haazyrn.glass

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas as AndroidCanvas
import android.os.SystemClock
import android.view.View
import android.view.ViewTreeObserver
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.views.ComposeProps
import expo.modules.kotlin.views.ExpoComposeView
import com.kyant.backdrop.backdrops.layerBackdrop
import com.kyant.backdrop.backdrops.rememberLayerBackdrop
import com.kyant.backdrop.drawBackdrop
import com.kyant.backdrop.effects.blur
import com.kyant.backdrop.effects.lens
import com.kyant.backdrop.effects.opacity
import com.kyant.backdrop.effects.vibrancy
import java.util.Collections
import java.util.IdentityHashMap
import java.util.WeakHashMap
import kotlin.math.roundToInt

class LiquidGlassProps : ComposeProps

class LiquidGlassBackdropView(context: Context, appContext: AppContext) :
  ExpoComposeView<LiquidGlassProps>(context, appContext, withHostingView = true) {

  init {
    // ComposeView is sometimes promoted to the activity root by Fabric when it is
    // placed inside an absolute-fill wrapper. Keep that host transparent so it can
    // never paint over the React Native screen while its backdrop is unavailable.
    setBackgroundColor(android.graphics.Color.TRANSPARENT)
  }

  override val props: LiquidGlassProps = LiquidGlassProps()

  var cornerRadius by mutableFloatStateOf(50f)
  var glassOpacity by mutableFloatStateOf(0.14f)
  var tintOpacity by mutableFloatStateOf(0.055f)
  var blurRadius by mutableFloatStateOf(1f)
  var lensSize by mutableFloatStateOf(8f)
  var lensDepth by mutableFloatStateOf(16f)
  var refreshKey: String = ""
    set(value) {
      if (field == value) return
      field = value
      if (isAttachedToWindow) {
        val root = rootView
        BackdropSnapshotRegistry.invalidate(root)
        root.invalidate()
      }
    }
  private var backdropSnapshot by mutableStateOf<ImageBitmap?>(null)
  private var snapshotLeft by mutableIntStateOf(0)
  private var snapshotTop by mutableIntStateOf(0)
  private var snapshotWidth by mutableIntStateOf(0)
  private var snapshotHeight by mutableIntStateOf(0)
  private var snapshotVersion by mutableIntStateOf(0)
  private var snapshotListener: ViewTreeObserver.OnPreDrawListener? = null
  private var observedViewTree: ViewTreeObserver? = null

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    BackdropSnapshotRegistry.register(this)
    val root = rootView
    BackdropSnapshotRegistry.invalidate(root)
    observedViewTree = root.viewTreeObserver
    snapshotListener = ViewTreeObserver.OnPreDrawListener {
      BackdropSnapshotRegistry.capture(root)
      true
    }
    observedViewTree?.addOnPreDrawListener(snapshotListener)
  }

  override fun onDetachedFromWindow() {
    snapshotListener?.let { listener ->
      observedViewTree?.takeIf { it.isAlive }?.removeOnPreDrawListener(listener)
    }
    snapshotListener = null
    observedViewTree = null
    BackdropSnapshotRegistry.unregister(this)
    backdropSnapshot = null
    super.onDetachedFromWindow()
  }

  internal fun updateSnapshot(bitmap: Bitmap, image: ImageBitmap, root: View, version: Int) {
    if (width <= 0 || height <= 0) return
    val rootLocation = IntArray(2)
    val viewLocation = IntArray(2)
    root.getLocationOnScreen(rootLocation)
    getLocationOnScreen(viewLocation)
    snapshotLeft = (viewLocation[0] - rootLocation[0]).coerceIn(0, (bitmap.width - width).coerceAtLeast(0))
    snapshotTop = (viewLocation[1] - rootLocation[1]).coerceIn(0, (bitmap.height - height).coerceAtLeast(0))
    snapshotWidth = width
    snapshotHeight = height
    backdropSnapshot = image
    snapshotVersion = version
  }

  @Composable
  override fun Content(modifier: Modifier) {
    val root = rootView
    val accidentallyFullScreen = width > 0 && height > 0 && root.width > 0 && root.height > 0 &&
      width >= root.width * 0.9f && height >= root.height * 0.9f
    if (accidentallyFullScreen) {
      Box(modifier = modifier.fillMaxSize())
    } else {
      LiquidGlassBackdropSurface(
        modifier = modifier.fillMaxSize(),
        cornerRadius = cornerRadius,
        backdropSnapshot = backdropSnapshot,
        snapshotLeft = snapshotLeft,
        snapshotTop = snapshotTop,
        snapshotWidth = snapshotWidth,
        snapshotHeight = snapshotHeight,
        snapshotVersion = snapshotVersion,
        glassOpacity = glassOpacity,
        tintOpacity = tintOpacity,
        blurRadius = blurRadius,
        lensSize = lensSize,
        lensDepth = lensDepth,
      )
    }
  }
}

private object BackdropSnapshotRegistry {
  private data class RootSnapshot(
    var bitmap: Bitmap? = null,
    var image: ImageBitmap? = null,
    var lastCaptureTime: Long = 0L,
    var version: Int = 0,
    var isCapturing: Boolean = false,
    var invalidated: Boolean = true,
  )

  private val views = Collections.newSetFromMap(WeakHashMap<LiquidGlassBackdropView, Boolean>())
  private val snapshots = WeakHashMap<View, RootSnapshot>()

  @Synchronized
  fun register(view: LiquidGlassBackdropView) {
    views.add(view)
  }

  @Synchronized
  fun unregister(view: LiquidGlassBackdropView) {
    views.remove(view)
  }

  @Synchronized
  fun invalidate(root: View) {
    snapshots.getOrPut(root) { RootSnapshot() }.invalidated = true
  }

  @Synchronized
  fun capture(root: View) {
    val attachedViews = views.filter {
      it.isAttachedToWindow && it.rootView === root && it.width > 0 && it.height > 0 &&
        !(root.width > 0 && root.height > 0 && it.width >= root.width * 0.9f && it.height >= root.height * 0.9f)
    }
    if (attachedViews.isEmpty()) return

    val snapshot = snapshots.getOrPut(root) { RootSnapshot() }
    if (snapshot.isCapturing) return

    val now = SystemClock.uptimeMillis()
    // Drawing the complete native hierarchy to a software bitmap on every frame
    // stalls Android, especially when multiple glass surfaces are mounted. 8–10
    // snapshots per second keep moving backdrops responsive without blocking UI.
    if (snapshot.invalidated || now - snapshot.lastCaptureTime >= 120L || snapshot.bitmap == null || snapshot.image == null) {
      val bitmap = snapshot.bitmap?.takeIf { it.width == root.width && it.height == root.height }
        ?: Bitmap.createBitmap(root.width.coerceAtLeast(1), root.height.coerceAtLeast(1), Bitmap.Config.ARGB_8888)
          .also { snapshot.bitmap = it }
      val canvas = AndroidCanvas(bitmap)
      canvas.drawColor(android.graphics.Color.TRANSPARENT, android.graphics.PorterDuff.Mode.CLEAR)

      val hiddenTargets = Collections.newSetFromMap(IdentityHashMap<View, Boolean>())
      attachedViews.forEach { glassView ->
        // Exclude only the glass surface from the snapshot. React Native can flatten
        // layout-only parents, so hiding the nominal parent may hide the full screen.
        hiddenTargets.add(glassView)
      }
      val previousVisibility = hiddenTargets.associateWith { it.visibility }

      snapshot.isCapturing = true
      try {
        hiddenTargets.forEach { it.visibility = View.INVISIBLE }
        root.draw(canvas)
        snapshot.image = bitmap.asImageBitmap()
        snapshot.version += 1
        snapshot.lastCaptureTime = now
        snapshot.invalidated = false
      } catch (_: RuntimeException) {
        // Keep the last complete snapshot if a frame cannot be drawn.
      } finally {
        previousVisibility.forEach { (view, visibility) -> view.visibility = visibility }
        snapshot.isCapturing = false
      }
    }

    val image = snapshot.image ?: return
    attachedViews.forEach { it.updateSnapshot(snapshot.bitmap ?: return@forEach, image, root, snapshot.version) }
  }
}

@Composable
private fun LiquidGlassBackdropSurface(
  modifier: Modifier,
  cornerRadius: Float,
  backdropSnapshot: ImageBitmap?,
  snapshotLeft: Int,
  snapshotTop: Int,
  snapshotWidth: Int,
  snapshotHeight: Int,
  snapshotVersion: Int,
  glassOpacity: Float,
  tintOpacity: Float,
  blurRadius: Float,
  lensSize: Float,
  lensDepth: Float,
) {
  // Reading the frame number invalidates this backdrop when its shared bitmap is redrawn in place.
  val currentFrame = snapshotVersion
  val backdrop = rememberLayerBackdrop {
    val snapshot = backdropSnapshot
    if (snapshot != null && currentFrame >= 0) {
      drawImage(
        image = snapshot,
        srcOffset = IntOffset(snapshotLeft, snapshotTop),
        srcSize = IntSize(snapshotWidth.coerceAtLeast(1), snapshotHeight.coerceAtLeast(1)),
        dstSize = IntSize(size.width.roundToInt().coerceAtLeast(1), size.height.roundToInt().coerceAtLeast(1)),
      )
    } else {
      drawRect(Color.Transparent)
    }
    drawContent()
  }
  val shape = RoundedCornerShape(cornerRadius.dp)

  Box(modifier = modifier) {
    Box(
      modifier = Modifier
        .fillMaxSize()
        .layerBackdrop(backdrop),
    )
    Box(
      modifier = Modifier
        .fillMaxSize()
        .drawBackdrop(
          backdrop = backdrop,
          shape = { shape },
          effects = {
            vibrancy()
            opacity(glassOpacity)
            blur(blurRadius.dp.toPx())
            lens(lensSize.dp.toPx(), lensDepth.dp.toPx())
          },
        highlight = { null },
        shadow = { null },
        innerShadow = { null },
          onDrawSurface = {
            drawRect(Color.White.copy(alpha = tintOpacity))
          },
        ),
    )
  }
}
