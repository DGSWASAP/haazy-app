import { Pressable, Text, View } from 'react-native';
import { Avatar, styles } from './CommunityUI';

export default function PostCard({ post, onOpen }) {
    return (
        <View style={styles.card}>
            <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${post.name}, ${post.title}, 게시글 보기`}
                onPress={() => onOpen(post.id)}
            >
                <View style={styles.authorRow}>
                    <Avatar name={post.name} />
                    <View style={{ flex: 1 }}>
                        <Text style={styles.name}>{post.name}</Text>
                        <Text style={styles.time}>{post.time}</Text>
                    </View>
                    <Text
                        style={[
                            styles.tag,
                            post.category === '심부름 후기' && styles.reviewTag,
                        ]}
                    >
                        {post.category}
                    </Text>
                </View>
                <Text style={styles.postTitle}>{post.title}</Text>
                <Text numberOfLines={2} style={styles.postBody}>
                    {post.body}
                </Text>
            </Pressable>
        </View>
    );
}
