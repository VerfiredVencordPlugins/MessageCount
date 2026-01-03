/*
 * Vencord, a Discord client mod
 * Copyright (c) 2024 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { NavContextMenuPatchCallback } from "@api/ContextMenu";
import { Devs } from "@utils/constants";
import definePlugin from "@utils/types";
import { ChannelStore, Menu, RestAPI, Toasts, UserStore } from "@webpack/common";

interface ChannelContextProps {
    channel: {
        id: string;
        type: number;
    };
}

function getChannelName(channelId: string): string {
    const channel = ChannelStore.getChannel(channelId);
    if (!channel) return "Bilinmeyen";

    if (channel.type === 1) {
        const recipient = channel.recipients?.[0];
        if (recipient) {
            const user = UserStore.getUser(recipient);
            return user?.username || "DM";
        }
        return "DM";
    }

    return channel.name || "Kanal";
}

async function countMessages(channelId: string) {
    const currentUser = UserStore.getCurrentUser();
    if (!currentUser) return;

    const channelName = getChannelName(channelId);

    Toasts.show({
        message: `${channelName} mesajları sayılıyor...`,
        type: Toasts.Type.MESSAGE,
        id: Toasts.genId()
    });

    try {
        // Search API ile mesaj sayısını al
        const response = await RestAPI.get({
            url: `/channels/${channelId}/messages/search?author_id=${currentUser.id}`
        });

        const totalCount = response.body.total_results || 0;

        Toasts.show({
            message: `${channelName}: ${totalCount} mesaj gönderdin`,
            type: Toasts.Type.SUCCESS,
            id: Toasts.genId()
        });
    } catch (e: any) {
        // Search API çalışmazsa manuel say
        await countMessagesManual(channelId, channelName, currentUser.id);
    }
}

async function countMessagesManual(channelId: string, channelName: string, userId: string) {
    let count = 0;
    let lastMessageId: string | undefined;

    try {
        while (true) {
            const url = lastMessageId
                ? `/channels/${channelId}/messages?limit=100&before=${lastMessageId}`
                : `/channels/${channelId}/messages?limit=100`;

            const response = await RestAPI.get({ url });
            const messages = response.body;

            if (!messages || messages.length === 0) break;

            count += messages.filter((m: any) => m.author.id === userId).length;
            lastMessageId = messages[messages.length - 1].id;

            // Rate limit için kısa bekle
            await new Promise(r => setTimeout(r, 500));
        }

        Toasts.show({
            message: `${channelName}: ${count} mesaj gönderdin`,
            type: Toasts.Type.SUCCESS,
            id: Toasts.genId()
        });
    } catch (e) {
        console.error("[MessageCount] Hata:", e);
        Toasts.show({
            message: "Mesaj sayısı alınamadı!",
            type: Toasts.Type.FAILURE,
            id: Toasts.genId()
        });
    }
}

async function countOtherMessages(channelId: string) {
    const currentUser = UserStore.getCurrentUser();
    if (!currentUser) return;

    const channel = ChannelStore.getChannel(channelId);
    if (!channel || channel.type !== 1) {
        Toasts.show({
            message: "Sadece DM'lerde çalışır!",
            type: Toasts.Type.FAILURE,
            id: Toasts.genId()
        });
        return;
    }

    const recipientId = channel.recipients?.[0];
    if (!recipientId) return;

    const otherUser = UserStore.getUser(recipientId);
    const otherName = otherUser?.username || "Karşı taraf";

    Toasts.show({
        message: `${otherName} mesajları sayılıyor...`,
        type: Toasts.Type.MESSAGE,
        id: Toasts.genId()
    });

    try {
        const response = await RestAPI.get({
            url: `/channels/${channelId}/messages/search?author_id=${recipientId}`
        });

        const totalCount = response.body.total_results || 0;

        Toasts.show({
            message: `${otherName}: ${totalCount} mesaj göndermiş`,
            type: Toasts.Type.SUCCESS,
            id: Toasts.genId()
        });
    } catch (e) {
        await countMessagesManual(channelId, otherName, recipientId);
    }
}

const ChannelContext: NavContextMenuPatchCallback = (children, { channel }: ChannelContextProps) => {
    if (!channel) return;

    // Sadece DM'lerde göster
    if (channel.type !== 1 && channel.type !== 3) return;

    children.push(
        <Menu.MenuGroup>
            <Menu.MenuItem
                id="message-count-mine"
                label="Benim Mesaj Sayım"
                action={() => countMessages(channel.id)}
            />
            {channel.type === 1 && (
                <Menu.MenuItem
                    id="message-count-other"
                    label="Karşı Tarafın Mesaj Sayısı"
                    action={() => countOtherMessages(channel.id)}
                />
            )}
        </Menu.MenuGroup>
    );
};

export default definePlugin({
    name: "MessageCount",
    description: "DM'deki mesaj sayını gösterir",
    authors: [{ name: "verfired", id: 1362177941882142923n }],

    contextMenus: {
        "channel-context": ChannelContext,
        "user-context": ChannelContext,
        "gdm-context": ChannelContext
    }
});
