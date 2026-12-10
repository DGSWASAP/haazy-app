import { LinearGradient } from 'expo-linear-gradient';
import { Platform, View, StyleSheet } from 'react-native';
import LiquidGlassBackdrop from '../../modules/liquid-glass-backdrop';

let NativeBlurView = null;
try {
    NativeBlurView = require('expo-blur').BlurView;
} catch {
    // 이전 dev client에서도 반투명 유리 레이어는 유지합니다.
}

function GlassBlur({ intensity, style }) {
    return NativeBlurView
        ? <NativeBlurView intensity={intensity} tint="light" experimentalBlurMethod="dimezisBlurView" style={style} />
        : <View style={[style, styles.fallbackBlur]} />;
}

/** 반투명 블러, 하이라이트, 테두리를 갖는 재사용 유리 표면입니다. */
export default function LiquidGlass({ children, style, intensity = 45, refreshKey }) {
    const cornerRadius = StyleSheet.flatten(style)?.borderRadius ?? 0;

    return (
        <View style={[styles.surface, style]}>
            {Platform.OS === 'android' ? (
                <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.androidTint]} />
            ) : (
                <GlassBlur intensity={intensity} style={StyleSheet.absoluteFill} />
            )}
            <LinearGradient
                pointerEvents="none"
                colors={['rgba(255,255,255,0.56)', 'rgba(255,255,255,0.22)', 'rgba(255,255,255,0.34)']}
                locations={[0, 0.48, 1]}
                style={StyleSheet.absoluteFill}
            />
            {Platform.OS === 'android' ? (
                <LiquidGlassBackdrop
                    pointerEvents="none"
                    cornerRadius={cornerRadius}
                    refreshKey={refreshKey}
                    style={StyleSheet.absoluteFill}
                />
            ) : null}
            <View pointerEvents="none" style={styles.rim} />
            {children}
        </View>
    );
}

const styles = StyleSheet.create({
    surface: { overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.18)' },
    androidTint: { backgroundColor: 'rgba(255,255,255,0.18)' },
    fallbackBlur: { backgroundColor: 'rgba(255,255,255,0.30)' },
    rim: { ...StyleSheet.absoluteFillObject, borderWidth: 1, borderColor: 'rgba(255,255,255,0.80)' },
});
