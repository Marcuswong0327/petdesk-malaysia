import { useEffect } from 'react'
import { StyleSheet, Text, View } from 'react-native'

type ToastProps = {
  message: string
  onClose: () => void
}

export function Toast({ message, onClose }: ToastProps) {
  useEffect(() => {
    const t = setTimeout(onClose, 2800)
    return () => clearTimeout(t)
  }, [message, onClose])

  return (
    <View style={styles.wrap} pointerEvents="none">
      <View style={styles.toast}>
        <Text style={styles.text}>{message}</Text>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    bottom: 40,
    left: 16,
    right: 16,
    zIndex: 2000,
    alignItems: 'center',
  },
  toast: {
    backgroundColor: '#134e4a',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    maxWidth: '100%',
  },
  text: { color: '#fff', fontWeight: '700', fontSize: 13, textAlign: 'center' },
})
