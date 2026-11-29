import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  useRef,
} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  Pressable,
  Image,
  Animated,
  Easing,
  AccessibilityInfo,
  useWindowDimensions,
  Alert,
} from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, usePathname } from 'expo-router';
import {
  Menu,
  X,
  Mic,
  LayoutDashboard,
  User,
  ChevronRight,
  LogOut,
  LogIn,
} from 'lucide-react-native';
import { Colors, Fonts, Spacing, Typography, MinTouchTarget } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { getInitials } from '@/utils/format';

interface SidebarContextValue {
  isOpen: boolean;
  openSidebar: () => void;
  closeSidebar: () => void;
  toggleSidebar: () => void;
}

const SidebarContext = createContext<SidebarContextValue | null>(null);

export function useSidebar(): SidebarContextValue {
  const ctx = useContext(SidebarContext);
  if (!ctx) {
    throw new Error('useSidebar must be used within SidebarProvider');
  }
  return ctx;
}

export function SidebarProvider({ children }: { children: React.ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);

  const openSidebar = useCallback(() => setIsOpen(true), []);
  const closeSidebar = useCallback(() => setIsOpen(false), []);
  const toggleSidebar = useCallback(() => setIsOpen((prev) => !prev), []);

  return (
    <SidebarContext.Provider value={{ isOpen, openSidebar, closeSidebar, toggleSidebar }}>
      {children}
    </SidebarContext.Provider>
  );
}

export function SidebarMenuButton() {
  const { toggleSidebar } = useSidebar();

  return (
    <TouchableOpacity
      style={styles.menuButton}
      onPress={toggleSidebar}
      activeOpacity={0.75}
      accessibilityRole="button"
      accessibilityLabel="Open navigation sidebar"
    >
      <Menu size={20} color={Colors.dark.text} />
    </TouchableOpacity>
  );
}

const NAV_ITEMS = [
  {
    label: 'Dashboard',
    href: '/(tabs)/history' as const,
    isActive: (path: string) => path === '/history',
    Icon: LayoutDashboard,
  },
  {
    label: 'Exercises',
    href: '/(tabs)' as const,
    isActive: (path: string) => path === '/' || path === '/index',
    Icon: Mic,
  },
];

export function AppSidebar() {
  const { isOpen, closeSidebar } = useSidebar();
  const { user, isAuthenticated, signOut } = useAuth();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  const drawerWidth = Math.min(Math.round(width * 0.82), 308);
  const [modalVisible, setModalVisible] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);

  const userName =
    user?.user_metadata?.full_name || user?.user_metadata?.name || 'Clario Speaker';
  const userEmail = user?.email ?? null;
  const avatarUrl: string | null =
    user?.user_metadata?.avatar_url || user?.user_metadata?.picture || null;
  const avatarError = !!avatarUrl && failedAvatarUrl === avatarUrl;
  const initials = getInitials(userName);
  const profileActive = pathname === '/profile';

  const [slideAnim] = useState(() => new Animated.Value(-drawerWidth));
  const [backdropAnim] = useState(() => new Animated.Value(0));
  const isOpenRef = useRef(isOpen);

  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => {});
  }, []);

  if (isOpen && !modalVisible) {
    setModalVisible(true);
  }

  useEffect(() => {
    if (isOpen) {
      slideAnim.setValue(-drawerWidth);
      backdropAnim.setValue(0);

      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: reduceMotion ? 0 : 220,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(backdropAnim, {
          toValue: 1,
          duration: reduceMotion ? 0 : 200,
          useNativeDriver: true,
        }),
      ]).start();
    } else if (modalVisible) {
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: -drawerWidth,
          duration: reduceMotion ? 0 : 180,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(backdropAnim, {
          toValue: 0,
          duration: reduceMotion ? 0 : 160,
          useNativeDriver: true,
        }),
      ]).start(() => {
        if (!isOpenRef.current) {
          setModalVisible(false);
        }
      });
    }
  }, [isOpen, drawerWidth, reduceMotion, modalVisible, slideAnim, backdropAnim]);

  const handleNavigate = (
    href: (typeof NAV_ITEMS)[number]['href'] | '/(tabs)/profile'
  ) => {
    closeSidebar();
    router.navigate(href);
  };

  const handleSignOut = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => {
          closeSidebar();
          await signOut();
          router.replace('/login');
        },
      },
    ]);
  };

  const handleSignIn = () => {
    closeSidebar();
    router.replace('/login');
  };

  return (
    <Modal
      visible={modalVisible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={closeSidebar}
    >
      <View style={styles.modalRoot}>
        <Animated.View style={[styles.backdrop, { opacity: backdropAnim }]}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={closeSidebar}
            accessibilityLabel="Close navigation sidebar"
          />
        </Animated.View>

        <Animated.View
          style={[
            styles.drawer,
            {
              width: drawerWidth,
              paddingTop: insets.top + Spacing.four,
              paddingBottom: insets.bottom + Spacing.four,
              paddingLeft: insets.left,
              transform: [{ translateX: slideAnim }],
            },
          ]}
        >
          {/* App Brand Header */}
          <View style={styles.brandHeader}>
            <View style={styles.brandInfo}>
              <Image
                source={require('../../assets/images/clario-icon.png')}
                style={styles.appIcon}
                resizeMode="contain"
              />
              <View style={styles.brandTextWrap}>
                <Text style={styles.appName}>Clario</Text>
                <Text style={styles.appSubtext} numberOfLines={2}>
                  Daily articulation practice
                </Text>
              </View>
            </View>

            <TouchableOpacity
              style={styles.closeButton}
              onPress={closeSidebar}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel="Close navigation sidebar"
            >
              <X size={18} color={Colors.dark.textSecondary} />
            </TouchableOpacity>
          </View>

          <View style={styles.divider} />

          {/* Navigation Destinations */}
          <View style={styles.navList}>
            {NAV_ITEMS.map(({ label, href, isActive, Icon }) => {
              const active = isActive(pathname);
              return (
                <TouchableOpacity
                  key={href}
                  style={[styles.navItem, active && styles.navItemActive]}
                  onPress={() => handleNavigate(href)}
                  activeOpacity={0.75}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  <Icon
                    size={20}
                    color={active ? Colors.dark.accent : Colors.dark.textSecondary}
                  />
                  <Text style={[styles.navLabel, active && styles.navLabelActive]}>
                    {label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Bottom Profile & Auth Actions */}
          <View style={styles.footer}>
            <View style={styles.footerDivider} />

            <TouchableOpacity
              style={[styles.profileRow, profileActive && styles.navItemActive]}
              onPress={() => handleNavigate('/(tabs)/profile')}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel="Open profile"
              accessibilityState={{ selected: profileActive }}
            >
              <View style={styles.avatarFrame}>
                {avatarUrl && !avatarError ? (
                  <ExpoImage
                    source={{ uri: avatarUrl }}
                    style={styles.avatarImage}
                    contentFit="cover"
                    transition={150}
                    onError={() => setFailedAvatarUrl(avatarUrl)}
                  />
                ) : initials ? (
                  <Text style={styles.avatarInitials}>{initials}</Text>
                ) : (
                  <User size={18} color={Colors.dark.text} />
                )}
              </View>

              <View style={styles.profileInfo}>
                <Text style={styles.profileName} numberOfLines={1}>
                  {userName}
                </Text>
                <Text
                  style={styles.profileEmail}
                  numberOfLines={1}
                  ellipsizeMode="middle"
                >
                  {userEmail ?? 'Guest session'}
                </Text>
              </View>

              <ChevronRight
                size={18}
                color={profileActive ? Colors.dark.accent : Colors.dark.textSecondary}
              />
            </TouchableOpacity>

            {isAuthenticated ? (
              <TouchableOpacity
                style={styles.signOutRow}
                onPress={handleSignOut}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityLabel="Sign out"
              >
                <LogOut size={18} color={Colors.dark.danger} />
                <Text style={styles.signOutLabel}>Sign out</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={styles.signOutRow}
                onPress={handleSignIn}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityLabel="Sign in"
              >
                <LogIn size={18} color={Colors.dark.accent} />
                <Text style={styles.signInLabel}>Sign in</Text>
              </TouchableOpacity>
            )}
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  menuButton: {
    width: MinTouchTarget,
    height: MinTouchTarget,
    borderRadius: 12,
    backgroundColor: Colors.dark.surface,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalRoot: {
    flex: 1,
    flexDirection: 'row',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(2, 6, 23, 0.72)',
  },
  drawer: {
    height: '100%',
    backgroundColor: Colors.dark.surface,
    borderRightWidth: 1,
    borderRightColor: Colors.dark.border,
    paddingRight: Spacing.three,
  },
  brandHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.four,
    gap: Spacing.two,
  },
  brandInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    flex: 1,
  },
  appIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
  },
  brandTextWrap: {
    flex: 1,
  },
  appName: {
    ...Typography.titleMedium,
    fontFamily: Fonts.display,
    color: Colors.dark.text,
  },
  appSubtext: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
    marginTop: 2,
  },
  closeButton: {
    width: MinTouchTarget,
    height: MinTouchTarget,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  divider: {
    height: 1,
    backgroundColor: Colors.dark.border,
    marginHorizontal: Spacing.four,
    marginBottom: Spacing.three,
  },
  navList: {
    flex: 1,
    paddingHorizontal: Spacing.three,
    gap: Spacing.one,
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    minHeight: MinTouchTarget + 4,
    paddingHorizontal: Spacing.four,
    borderRadius: 14,
  },
  navItemActive: {
    backgroundColor: Colors.dark.surfaceElevated,
  },
  navLabel: {
    ...Typography.labelLarge,
    color: Colors.dark.textSecondary,
    fontSize: 15,
  },
  navLabelActive: {
    color: Colors.dark.text,
    fontFamily: Fonts.sansBold,
  },
  footer: {
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    gap: Spacing.one,
  },
  footerDivider: {
    height: 1,
    backgroundColor: Colors.dark.border,
    marginHorizontal: Spacing.one,
    marginBottom: Spacing.two,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    minHeight: MinTouchTarget + 8,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: 14,
  },
  avatarFrame: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.dark.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.dark.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  avatarInitials: {
    ...Typography.labelLarge,
    color: Colors.dark.text,
    fontSize: 13,
    fontFamily: Fonts.sansBold,
  },
  profileInfo: {
    flex: 1,
    minWidth: 0,
  },
  profileName: {
    ...Typography.labelLarge,
    color: Colors.dark.text,
  },
  profileEmail: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
    marginTop: 1,
  },
  signOutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    minHeight: MinTouchTarget,
    paddingHorizontal: Spacing.three + 2,
    borderRadius: 14,
    backgroundColor: Colors.dark.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.dark.borderLight,
    marginTop: Spacing.one,
  },
  signOutLabel: {
    ...Typography.labelLarge,
    color: Colors.dark.danger,
  },
  signInLabel: {
    ...Typography.labelLarge,
    color: Colors.dark.accent,
  },
});
