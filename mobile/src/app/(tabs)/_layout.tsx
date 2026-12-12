import { Tabs } from 'expo-router';
import { AppSidebar, SidebarProvider } from '@/components/AppSidebar';

export default function TabLayout() {
  return (
    <SidebarProvider>
      <Tabs
        tabBar={() => null}
        screenOptions={{
          headerShown: false,
        }}
      >
        <Tabs.Screen name="index" options={{ title: 'Exercises' }} />
        <Tabs.Screen name="history" options={{ title: 'Dashboard' }} />
        <Tabs.Screen name="frameworks" options={{ title: 'Framework Guide' }} />
        <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
      </Tabs>
      <AppSidebar />
    </SidebarProvider>
  );
}
