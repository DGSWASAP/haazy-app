import { ScrollView, Text, View } from 'react-native';
import { Avatar, styles } from './CommunityUI';

export default function PostDetail({ post }) {
    return (
        <>
            <ScrollView
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={styles.detailContent}
            >
                <View style={styles.authorRow}>
                    <Avatar name={post.name} />
                    <View style={{ flex: 1 }}>
                        <Text style={styles.name}>{post.name}</Text>
                        <Text style={styles.time}>{post.time}</Text>
                    </View>
                    <Text style={styles.tag}>{post.category}</Text>
                </View>
                <Text style={styles.detailTitle}>{post.title}</Text>
                <Text style={styles.detailBody}>{post.body}</Text>
            </ScrollView>
        </>
    );
}
